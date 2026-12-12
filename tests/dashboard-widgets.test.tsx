import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { DashboardWidgetConfig, DashboardWidgetType } from '@shared/types/dashboard'
import type { DeviceRecord } from '@shared/types/project'
import type { DiagnosticsInfo } from '@shared/types/ipc'
import {
  CommandWidget,
  DeviceStatusWidget,
  GaugeWidget,
  ImageWidget,
  IndicatorWidget,
  MetricWidget,
  MissingWidget,
  StatDevicesWidget,
  TableWidget,
  type WidgetRenderProps
} from '../src/renderer/src/components/dashboard-widgets'
import {
  WIDGET_LIST,
  WIDGET_REGISTRY,
  seedWidgetConfig
} from '../src/renderer/src/components/widget-registry'

function device(overrides: Partial<DeviceRecord>): DeviceRecord {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    projectId: null,
    projectName: null,
    name: 'Station météo',
    transport: 'mqtt',
    mqttClientId: 'station-meteo',
    serialPort: null,
    serialBaud: null,
    ip: null,
    mac: null,
    model: null,
    firmware: null,
    status: 'online',
    lastSeenAt: Date.now(),
    lastState: null,
    createdAt: 0,
    updatedAt: 0,
    ...overrides
  }
}

const diagnostics: DiagnosticsInfo = {
  timestamp: 0,
  uptimeSeconds: 0,
  cpuPercent: 0,
  memory: { workingSetBytes: 0, privateBytes: 0, sharedBytes: 0 },
  processes: [],
  databasePath: 'nexus.db',
  databaseSizeBytes: 0,
  mqttStatus: 'connected',
  mqtt: {
    status: 'connected',
    brokerUrl: null,
    brokerInstalled: false,
    brokerManaged: false,
    receivedMessages: 12,
    rejectedMessages: 0,
    lastMessageAt: null,
    lastError: null,
    subscriptions: []
  }
}

function props(
  config: DashboardWidgetConfig,
  devices: DeviceRecord[],
  info: DiagnosticsInfo | null = diagnostics
): WidgetRenderProps {
  return { config, devices, diagnostics: info }
}

const config: DashboardWidgetConfig = {
  deviceId: '11111111-1111-4111-8111-111111111111',
  metricKey: 'temperature'
}

describe('widgets de tableau de bord', () => {
  it('mesure le rendu serveur de 50 widgets (microbenchmark)', () => {
    const renderBoard = (count: number): string =>
      renderToStaticMarkup(
        <div>
          {Array.from({ length: count }, (_, index) => (
            <MetricWidget
              key={`benchmark-${index}`}
              {...props(
                { ...config, title: `Mesure ${index}` },
                [device({ lastState: { telemetry: { temperature: 20 + (index % 10) } } })],
                null
              )}
            />
          ))}
        </div>
      )

    for (let i = 0; i < 5; i += 1) renderBoard(50)
    const samples: number[] = []
    for (let i = 0; i < 25; i += 1) {
      const start = performance.now()
      const markup = renderBoard(50)
      samples.push(performance.now() - start)
      expect(new Set(markup.match(/Mesure \d+/g) ?? [])).toHaveLength(50)
    }
    samples.sort((a, b) => a - b)
    const median = samples[Math.floor(samples.length / 2)]
    const p95 = samples[Math.ceil(samples.length * 0.95) - 1]
    console.info(
      `[widget-render-bench] SSR, 50 widgets, 25 runs: median=${median.toFixed(2)} ms, p95=${p95.toFixed(2)} ms`
    )
  })

  it('rend 100 widgets sans perdre de configuration ni de mesure', () => {
    const markup = renderToStaticMarkup(
      <div>
        {Array.from({ length: 100 }, (_, index) => (
          <MetricWidget
            key={`widget-${index}`}
            {...props({ ...config, title: `Mesure ${index}` }, [
              device({ lastState: { telemetry: { temperature: 20 + (index % 10) } } })
            ])}
          />
        ))}
      </div>
    )
    expect(new Set(markup.match(/Mesure \d+/g) ?? [])).toHaveLength(100)
    expect(markup).toContain('>29.0<')
  })

  it('affiche le nombre d’appareils et ceux en ligne', () => {
    const markup = renderToStaticMarkup(
      <StatDevicesWidget
        {...props({}, [
          device({ id: 'd1', status: 'online' }),
          device({ id: 'd2', status: 'offline' }),
          device({ id: 'd3', status: 'online' })
        ])}
      />
    )
    expect(markup).toContain('Appareils')
    expect(markup).toContain('>3<')
    expect(markup).toContain('2 en ligne')
  })

  it('affiche la valeur d’une mesure avec son unité', () => {
    const markup = renderToStaticMarkup(
      <MetricWidget
        {...props(config, [device({ lastState: { telemetry: { temperature: 23.46 } } })])}
      />
    )
    expect(markup).toContain('Température')
    expect(markup).toContain('23.5')
    expect(markup).toContain('°C')
  })

  it('affiche un tiret quand la mesure est absente', () => {
    const markup = renderToStaticMarkup(
      <MetricWidget {...props(config, [device({ lastState: null })])} />
    )
    expect(markup).toContain('--')
  })

  it('affiche une valeur interne NEXUS', () => {
    const markup = renderToStaticMarkup(
      <MetricWidget
        {...props({ source: 'internal', internalKey: 'devices-online' }, [
          device({ status: 'online' }),
          device({ id: 'd2', status: 'offline' })
        ])}
      />
    )
    expect(markup).toContain('Appareils en ligne')
    expect(markup).toContain('1')
  })

  it('affiche l’état vide et le nom des appareils', () => {
    const empty = renderToStaticMarkup(<DeviceStatusWidget {...props({}, [])} />)
    expect(empty).toContain('Aucun appareil')

    const filled = renderToStaticMarkup(
      <DeviceStatusWidget {...props({}, [device({ name: 'Capteur salon' })])} />
    )
    expect(filled).toContain('Capteur salon')
    expect(filled).toContain('En ligne')
  })

  it('affiche le libellé du widget manquant', () => {
    expect(renderToStaticMarkup(<MissingWidget />)).toContain('Widget indisponible')
  })

  it('affiche une jauge avec ses bornes', () => {
    const markup = renderToStaticMarkup(
      <GaugeWidget
        {...props({ ...config, min: 0, max: 50 }, [
          device({ lastState: { telemetry: { temperature: 23.46 } } })
        ])}
      />
    )
    expect(markup).toContain('23.5')
    expect(markup).toContain('°C')
    expect(markup).toContain('0 – 50')
    expect(markup).toContain('aria-label="Température : 23.5 °C"')
  })

  it('colore un indicateur selon ses seuils', () => {
    const markup = renderToStaticMarkup(
      <IndicatorWidget
        {...props({ ...config, direction: 'above', warning: 20, danger: 25 }, [
          device({ lastState: { telemetry: { temperature: 26 } } })
        ])}
      />
    )
    expect(markup).toContain('text-danger')
    expect(markup).toContain('Danger à 25')
  })

  it('affiche un tableau de plusieurs mesures', () => {
    const markup = renderToStaticMarkup(
      <TableWidget
        {...props({ ...config, metrics: ['temperature', 'humidity'] }, [
          device({ lastState: { telemetry: { temperature: 23.46, humidity: 55.2 } } })
        ])}
      />
    )
    expect(markup).toContain('Température')
    expect(markup).toContain('23.5')
    expect(markup).toContain('Humidité')
    expect(markup).toContain('55.2')
  })

  it('accepte une image http(s) et refuse les schémas dangereux', () => {
    const valid = renderToStaticMarkup(
      <ImageWidget
        {...props({ imageUrl: 'https://exemple.fr/photo.jpg', caption: 'Vue du salon' }, [])}
      />
    )
    expect(valid).toContain('src="https://exemple.fr/photo.jpg"')
    expect(valid).toContain('Vue du salon')

    const invalid = renderToStaticMarkup(
      <ImageWidget {...props({ imageUrl: 'javascript:alert(1)' }, [])} />
    )
    expect(invalid).toContain('Image invalide')
    expect(invalid).not.toContain('javascript:')
  })

  it('affiche un bouton de commande annoncé par l’appareil', () => {
    const markup = renderToStaticMarkup(
      <CommandWidget
        {...props({ ...config, command: 'led' }, [
          device({
            lastState: {
              capabilities: {
                commands: [{ key: 'led', label: 'Allumer la LED', kind: 'action' }]
              }
            }
          })
        ])}
      />
    )
    expect(markup).toContain('Allumer la LED')
    expect(markup).toContain('<button')
    expect(markup).not.toContain('disabled=""')
  })
})

describe('registre des widgets', () => {
  it('expose exactement un composant par type', () => {
    expect(WIDGET_LIST).toHaveLength(11)
    const types = new Set(WIDGET_LIST.map((entry) => entry.type))
    expect(types.size).toBe(WIDGET_LIST.length)
    for (const entry of WIDGET_LIST) {
      expect(WIDGET_REGISTRY[entry.type]).toBe(entry)
      expect(entry.Component).toBeTruthy()
      expect(entry.size.w).toBeGreaterThan(0)
      expect(entry.size.h).toBeGreaterThan(0)
    }
  })

  it('prépare une configuration prête à l’emploi', () => {
    const target = device({
      lastState: { telemetry: { temperature: 20, humidity: 50 } }
    })
    const seeded = seedWidgetConfig('metric', [target])
    expect(seeded.deviceId).toBe(target.id)
    expect(seeded.metricKey).toBe('temperature')

    const internal = seedWidgetConfig('metric', [target])
    expect(internal.deviceId).toBeTruthy()
    expect(seedWidgetConfig('gauge', [target])).toMatchObject({ min: 0, max: 100 })
  })

  it('liste chaque type connu du registre', () => {
    const types: DashboardWidgetType[] = WIDGET_LIST.map((entry) => entry.type)
    for (const type of types) {
      expect(WIDGET_REGISTRY[type].label.length).toBeGreaterThan(0)
    }
  })
})
