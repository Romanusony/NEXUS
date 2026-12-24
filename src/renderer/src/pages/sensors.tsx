import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useDeviceStore } from '../store/device-store'
import { useLinks, statusLabel } from '../hooks/use-links'
import { unwrap } from '../lib/api'
import { fmt, useLocal } from '../lib/studio'
import { Plot } from '../components/scope'
import { PageHeader } from '../components/page-header'
import type { Responses } from '@shared/actions'
import { telemetryValues } from '../lib/telemetry'
import { useSettingsStore } from '../store/settings-store'
export default function Sensors() {
  const devices = useDeviceStore((s) => s.devices),
    links = useLinks(),
    strips = useSettingsStore((s) => s.settings?.wledStrips ?? [])
  const [hours, period] = useState(24),
    [ids, choose] = useState<string[]>([]),
    [data, set] = useState<Responses['history']>(),
    [error, fail] = useState(''),
    [icons, icon] = useLocal<Record<string, string>>('deviceIcons', {})
  const [names, name] = useLocal<Record<string, string>>('names', {})
  const [freq, interval] = useState(''),
    [pause, hold] = useState(false)
  useEffect(() => {
    let live = true
    const load = async () => {
      try {
        const v = await unwrap(window.nexus.studio({ op: 'history', ids, hours }))
        if (live) {
          set(v)
          fail('')
        }
      } catch (e) {
        fail(String(e))
      }
    }
    if (!pause) void load()
    const timer = setInterval(
      () => {
        if (!pause && !document.hidden) void load()
      },
      hours > 168 ? 30000 : 4000
    )
    return () => {
      live = false
      clearInterval(timer)
    }
  }, [hours, ids, pause])
  const sources = [
    ...devices.map((d) => ({ id: d.id, name: d.name })),
    ...Array.from(
      new Set([
        ...(data?.sources ?? []),
        ...links.filter((l) => l.transport === 'usb').map((l) => l.id)
      ])
    ).map((id) => ({ id, name: names[id] || id }))
  ]
  return (
    <section className="lab">
      <PageHeader
        title="Capteurs & réseau"
        description="Historique local · mesures MQTT et USB"
        action={<Link to="/diagnostics">Diagnostic système</Link>}
      />
      <article>
        <div className="tools">
          <h2>Comparer</h2>
          <select value={hours} onChange={(e) => period(+e.target.value)}>
            {[1, 6, 24, 168, 720, 8760].map((h) => (
              <option key={h} value={h}>
                {h < 48 ? h + ' h' : h / 24 + ' jours'}
              </option>
            ))}
          </select>
          <button onClick={() => hold(!pause)}>{pause ? 'Reprendre' : 'Pause'}</button>
          <label>
            Enregistrer toutes les (s)
            <input
              min={0}
              max={3600}
              type="number"
              value={freq || String(data?.interval ?? 0)}
              onChange={(e) => interval(e.target.value)}
            />
          </label>
          <button
            onClick={() =>
              void unwrap(
                window.nexus.studio({ op: 'history', hours, ids, interval: Number(freq) })
              )
                .then(set)
                .catch((e) => fail(String(e)))
            }
            disabled={!freq}
          >
            Appliquer
          </button>
        </div>
        <p>
          0 conserve chaque mesure de projet. Le moniteur COM conserve au maximum un échantillon par
          seconde pendant 30 jours. Les courbes montrent des moyennes par intervalle, selon la
          rétention disponible.
        </p>
        <div className="tools">
          {sources.map((d) => (
            <label key={d.id}>
              <input
                type="checkbox"
                disabled={ids.length >= 8 && !ids.includes(d.id)}
                checked={ids.includes(d.id)}
                onChange={() =>
                  choose(ids.includes(d.id) ? ids.filter((i) => i !== d.id) : [...ids, d.id])
                }
              />
              {d.name}
            </label>
          ))}
        </div>
        {error && <p role="alert">{error}</p>}
        {ids.length ? (
          <Plot rows={data?.rows ?? []} />
        ) : (
          <p>
            Sélectionnez jusqu’à huit appareils. <Link to="/devices">Gérer les appareils</Link>
          </p>
        )}
      </article>
      <article>
        <h2>Carte des connexions</h2>
        <p>
          Le délai affiché est celui de la dernière commande acquittée. RSSI fourni par le capteur.
          Le trafic total par appareil et les délais non mesurés sont indisponibles.
        </p>
        <div className="network">
          <b>NEXUS · PC</b>
          {[
            ...devices.map((d) => ({
              id: d.id,
              label: d.name,
              channel: d.transport,
              address: d.ip || d.serialPort,
              status: d.status,
              detail:
                (d.lastSeenAt ? new Date(d.lastSeenAt).toLocaleString() : '—') +
                ' · RSSI ' +
                fmt(telemetryValues(d).rssi ?? d.lastState?.rssi, ' dBm') +
                ' · délai ' +
                fmt(data?.latency[d.id], ' ms'),
              url: '/devices/' + d.id
            })),
            ...links
              .filter((l) => l.saved)
              .map((l) => ({
                id: l.id,
                label: names[l.id] || l.model,
                channel: l.transport,
                address: l.id,
                status: statusLabel[l.status],
                detail: l.error || l.log.at(-1),
                url: l.transport === 'usb' ? '/usb' : '/govee'
              })),
            ...strips.map((l) => ({
              id: l.id,
              label: l.name,
              channel: 'WLED',
              address: l.host,
              status: 'voir WLED',
              detail: '',
              url: '/wled'
            }))
          ].map((d) => (
            <div className="tools" key={d.id}>
              <input
                aria-label="Icône"
                style={{ width: 54 }}
                placeholder="◈"
                maxLength={4}
                value={icons[d.id] ?? ''}
                onChange={(e) => icon({ ...icons, [d.id]: e.target.value })}
              />
              <b>{d.channel.toUpperCase()}</b>
              <Link to={d.url}>{d.label}</Link>
              {d.address} · {d.status} {d.detail}
              {['usb', 'ble'].includes(d.channel) && (
                <input
                  placeholder="Nom personnalisé"
                  value={names[d.id] ?? ''}
                  onChange={(e) => name({ ...names, [d.id]: e.target.value })}
                />
              )}
            </div>
          ))}
        </div>
      </article>
      <article>
        <h2>Connexions, déconnexions et erreurs</h2>
        {data?.events.length
          ? data.events.map((e, i) => <p key={i}>{e}</p>)
          : 'Aucun événement enregistré.'}
      </article>
    </section>
  )
}
