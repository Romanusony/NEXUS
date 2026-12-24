import { it, expect, vi } from 'vitest'
import { NexusDatabase } from '../src/main/db/database'
import { DeviceRepository } from '../src/main/repositories/device-repository'
import { TelemetryRepository } from '../src/main/repositories/telemetry-repository'
import { Studio } from '../src/main/services/studio'
import { Scope } from '../src/main/services/scope'
import type { LocalLinks } from '../src/main/services/local-links'
import type { SerialManager } from '../src/main/services/serial-manager'
import { WeatherRules } from '../src/main/services/weather-rules'
import { forecast } from '../src/main/services/weather'
import { weatherRule, type Weather } from '../src/shared/weather'
import type { Responses } from '../src/shared/actions'

vi.mock('electron', () => ({ app: {}, dialog: {} }))
vi.mock('../src/main/ipc/handle', () => ({ handle: vi.fn() }))
vi.mock('../src/main/services/weather', () => ({ forecast: vi.fn() }))
it('compare deux sources simulées, limite les écritures et restitue les collectes SQLite', async () => {
  const db = new NexusDatabase(':memory:')
  const devices = new DeviceRepository(db),
    telemetry = new TelemetryRepository(db)
  const d = devices.ensureByMqttClientId('fixture-test')
  expect(d.projectId).toBeNull()
  const links = { scope: new Scope() } as LocalLinks
  const service = new Studio(db, links, devices, telemetry, {} as SerialManager)
  try {
    const input = { op: 'history' as const, ids: [d.id, 'COM7'], hours: 1, interval: 10 }
    await service['run'](input)
    const t = Date.now() - 40000
    telemetry.record(d.id, t, { temperature: 21 })
    telemetry.record(d.id, t + 500, { temperature: 77, humidity: 43 })
    links.scope.receive('COM7', '← temperature:25', t)
    links.scope.receive('COM7', '← temperature:99', t + 500)
    links.scope.receive('COM7', '← temperature:27', t + 15000)
    service.track('COM7', 'ready')
    service.track('COM7', 'error', 'Simulation de débranchement')
    service.track('COM7', 'error', 'Simulation de débranchement')
    const result = (await service['run'](input)) as Responses['history']
    expect(result.interval).toBe(10)
    expect(result.sources).toEqual(['COM7'])
    expect(result.events).toHaveLength(2)
    expect(result.rows.flatMap((row) => Object.values(row.values)).sort((a, b) => a - b)).toEqual([
      21, 25, 27, 43
    ])
  } finally {
    service.stop()
    db.close()
  }
})
it('évite de répéter une alerte météo active, même à la réouverture de la base', async () => {
  const db = new NexusDatabase(':memory:')
  let wind = 60
  vi.mocked(forecast).mockImplementation(
    async () =>
      ({
        current: { time: '2026-06-01T10:15' },
        hourly: { time: ['2026-06-01T10:00'], wind_speed_10m: [wind] },
        stale: false
      }) as unknown as Weather
  )
  const r = weatherRule.parse({
    id: crypto.randomUUID(),
    enabled: true,
    place: { lat: 1, lon: 1, name: 'Simulation' },
    key: 'wind_speed_10m',
    below: false,
    threshold: 40,
    from: 0,
    until: 24,
    action: 'Govee',
    target: '000000000001',
    color: '#33aabb'
  })
  const links = { run: vi.fn().mockResolvedValue(undefined) } as unknown as LocalLinks
  let engine = new WeatherRules(db, links)
  try {
    engine.list([r])
    await engine['check']()
    expect(links.run).toHaveBeenCalledTimes(1)
    engine.stop()
    engine = new WeatherRules(db, links)
    await engine['check']()
    expect(links.run).toHaveBeenCalledTimes(1)
    wind = 25
    await engine['check']()
    wind = 70
    await engine['check']()
    expect(links.run).toHaveBeenCalledTimes(2)
    expect(engine.list().events).toHaveLength(3)
  } finally {
    engine.stop()
    db.close()
  }
})
