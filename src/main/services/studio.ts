import { IPC_CHANNELS } from '@shared/constants/channels'
import { action, type Action, type Responses } from '@shared/actions'
import { point, type Place, type Row } from '@shared/studio'
import type { DeviceRecord } from '@shared/types/project'
import { handle } from '../ipc/handle'
import type { NexusDatabase } from '../db/database'
import type { LocalLinks } from './local-links'
import type { DeviceRepository } from '../repositories/device-repository'
import type { TelemetryRepository } from '../repositories/telemetry-repository'
import { grid, archive, forecast, search, radar } from './weather'
import { WeatherRules } from './weather-rules'
import { Remote } from './remote'
import type { SerialManager } from './serial-manager'
import { Flasher } from './flasher'
export class Studio {
  private rules: WeatherRules
  private remote: Remote
  private flash: Flasher
  private last = new Map<string, number>()
  private states = new Map<string, string>()
  private place?: Place
  private timer?: ReturnType<typeof setInterval>
  private stopped = false
  constructor(
    private db: NexusDatabase,
    private links: LocalLinks,
    private devices: DeviceRepository,
    private telemetry: TelemetryRepository,
    private serial: SerialManager
  ) {
    this.rules = new WeatherRules(db, links)
    this.remote = new Remote(links, devices, () => this.summary())
    this.flash = new Flasher()
    db.run(
      'CREATE TABLE IF NOT EXISTS scope_samples (port TEXT, t INTEGER, payload TEXT, PRIMARY KEY(port,t))'
    )
    db.run('CREATE TABLE IF NOT EXISTS connection_events (t INTEGER,message TEXT)')
    telemetry.interval = Number(db.getSetting('sample.seconds') || 0)
    links.scope.onSample = (port, row) => {
      if (row.t - (this.last.get(port) ?? 0) < Math.max(1, telemetry.interval) * 1000) return
      this.last.set(port, row.t)
      try {
        db.run(
          'INSERT OR REPLACE INTO scope_samples VALUES(?,?,?)',
          port,
          row.t,
          JSON.stringify(row.values)
        )
      } catch (e) {
        this.event(String(e))
      }
    }
    try {
      this.place = point.safeParse(JSON.parse(db.getSetting('meteo.place') || 'null')).data
    } catch {
      /* aucun lieu */
    }
    const maintain = () => {
      db.run('DELETE FROM scope_samples WHERE t<?', Date.now() - 30 * 86400000)
      db.run(
        'DELETE FROM connection_events WHERE rowid NOT IN (SELECT rowid FROM connection_events ORDER BY t DESC LIMIT 500)'
      )
    }
    maintain()
    this.timer = setInterval(maintain, 3600000)
    links.onState = (l) => this.track(l.id, l.status, l.error)
    handle(IPC_CHANNELS.STUDIO, action, (q) => this.run(q))
  }
  private event(message: string) {
    if (!this.stopped) this.db.run('INSERT INTO connection_events VALUES(?,?)', Date.now(), message)
  }
  track(id: string, status: string, reason?: string) {
    if (this.states.get(id) !== status) {
      this.states.set(id, status)
      this.event(id + ' · ' + status + (reason ? ' · ' + reason : ''))
    }
  }
  device(d: DeviceRecord) {
    this.track(d.name + ' · ' + d.mqttClientId, d.status, String(d.lastState?.reason ?? ''))
  }
  stop() {
    this.stopped = true
    clearInterval(this.timer)
    this.rules.stop()
    this.remote.stop()
    this.links.scope.onSample = undefined
  }
  private fetched = 0
  private summary() {
    if (this.place && Date.now() - this.fetched > 900000) {
      this.fetched = Date.now()
      void this.run({ op: 'forecast', place: this.place }).catch(() => {})
    }
    return this.db.getSetting('meteo.summary') ?? 'Choisissez un lieu dans Weather.'
  }
  private async run(q: Action): Promise<Responses[keyof Responses]> {
    switch (q.op) {
      case 'pausePort':
        await this.serial.setPaused(q.id, q.paused)
        return q.paused
      case 'summary':
        return this.summary()
      case 'remote':
        return this.remote.run(q)
      case 'flash':
        return this.flash.run(q)
      case 'rules':
        return this.rules.list(q.save)
      case 'search':
        return search(q.q)
      case 'grid':
        return grid(q.points, q.timezone)
      case 'radar':
        return radar()
      case 'archive':
        return archive(q.place, q.year)
      case 'forecast': {
        if (!q.compare) {
          this.fetched = Date.now()
          this.place = q.place
          this.db.setSetting('meteo.place', JSON.stringify(q.place))
        }
        const w = await forecast(q.place)
        if (!this.stopped && this.place === q.place)
          this.db.setSetting(
            'meteo.summary',
            (w.stale ? 'Cache · ' : '') +
              q.place.name +
              ' · ' +
              (w.current.temperature_2m ?? '—') +
              ' °C · vent ' +
              (w.current.wind_speed_10m ?? '—') +
              ' km/h · Open-Meteo ' +
              w.current.time.replace('T', ' ')
          )
        return w
      }
      case 'history': {
        if (q.interval !== undefined) {
          this.db.setSetting('sample.seconds', String(q.interval))
          this.telemetry.interval = q.interval
        }
        const start = Date.now() - q.hours * 3600000,
          step = Math.max(1000, Math.floor((q.hours * 3600000) / 1000))
        const buckets = new Map<number, Row>()
        const list = this.devices.list()
        for (const id of new Set(q.ids)) {
          const name = list.find((d) => d.id === id)?.name ?? id
          const usb = /^COM\d+$/.test(id)
          const rows = this.db.all<{ t: number; k: string; v: number }>(
            usb
              ? 'SELECT CAST(t/? AS INTEGER)*? AS bucket, j.key AS k, AVG(j.value) AS v, MIN(t) AS t FROM scope_samples,json_each(payload) j WHERE port=? AND scope_samples.t>=? GROUP BY bucket,k'
              : 'SELECT CAST(recorded_at/? AS INTEGER)*? AS bucket,metric_key AS k,AVG(value) AS v,MIN(recorded_at) AS t FROM telemetry_history WHERE device_id=? AND recorded_at>=? GROUP BY bucket,k',
            step,
            step,
            id,
            start
          )
          for (const r of rows) {
            const t = Math.floor(r.t / step) * step
            const row = buckets.get(t) ?? { t, values: {} as Record<string, number> }
            row.values[name + ' · ' + id.slice(0, 5) + ' / ' + r.k] = r.v
            buckets.set(t, row)
          }
        }
        const latency = Object.fromEntries(
          this.db
            .all<{ id: string; ms: number }>(
              "SELECT device_id AS id,completed_at-created_at AS ms,MAX(created_at) FROM command_log WHERE status='succeeded' AND completed_at IS NOT NULL GROUP BY device_id"
            )
            .map((d) => [d.id, d.ms])
        )
        return {
          latency,
          rows: Array.from(buckets.values()).sort((a, b) => a.t - b.t),
          interval: this.telemetry.interval,
          events: this.db
            .all<{ t: number; message: string }>(
              'SELECT * FROM connection_events ORDER BY t DESC LIMIT 80'
            )
            .map((r) => new Date(r.t).toLocaleString('fr-FR') + ' · ' + r.message),
          sources: this.db
            .all<{ port: string }>('SELECT DISTINCT port FROM scope_samples')
            .map((r) => r.port)
        }
      }
    }
  }
}
