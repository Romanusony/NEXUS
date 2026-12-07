import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { DashboardWidgetConfig } from '@shared/types/dashboard'
import type { DeviceRecord } from '@shared/types/project'
import {
  DeviceStatusWidget,
  MetricWidget,
  MissingWidget,
  StatDevicesWidget
} from '../src/renderer/src/components/dashboard-widgets'

function device(overrides: Partial<DeviceRecord>): DeviceRecord {
  return {
    id: 'd1',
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

const config: DashboardWidgetConfig = {
  deviceId: 'd1',
  metricKey: 'temperature'
}

describe('widgets de tableau de bord', () => {
  it('affiche le nombre d’appareils et ceux en ligne', () => {
    const markup = renderToStaticMarkup(
      <StatDevicesWidget
        devices={[
          device({ id: 'd1', status: 'online' }),
          device({ id: 'd2', status: 'offline' }),
          device({ id: 'd3', status: 'online' })
        ]}
      />
    )
    expect(markup).toContain('Appareils')
    expect(markup).toContain('>3<')
    expect(markup).toContain('2 en ligne')
  })

  it('affiche la valeur d’une mesure avec son unité', () => {
    const markup = renderToStaticMarkup(
      <MetricWidget
        config={config}
        devices={[device({ lastState: { telemetry: { temperature: 23.46 } } })]}
      />
    )
    expect(markup).toContain('Température')
    expect(markup).toContain('23.5')
    expect(markup).toContain('°C')
  })

  it('affiche un tiret quand la mesure est absente', () => {
    const markup = renderToStaticMarkup(
      <MetricWidget config={config} devices={[device({ lastState: null })]} />
    )
    expect(markup).toContain('--')
  })

  it('affiche l’état vide et le nom des appareils', () => {
    const empty = renderToStaticMarkup(<DeviceStatusWidget devices={[]} />)
    expect(empty).toContain('Aucun appareil detecte.')

    const filled = renderToStaticMarkup(
      <DeviceStatusWidget devices={[device({ name: 'Capteur salon' })]} />
    )
    expect(filled).toContain('Capteur salon')
    expect(filled).toContain('En ligne')
  })

  it('affiche le libellé du widget manquant', () => {
    expect(renderToStaticMarkup(<MissingWidget />)).toContain('Widget indisponible')
  })
})
