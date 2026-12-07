import { memo, useEffect, useState } from 'react'
import { Activity, Cpu, RadioTower } from 'lucide-react'
import type { DashboardWidgetConfig } from '@shared/types/dashboard'
import type { DeviceRecord } from '@shared/types/project'
import type { TelemetryPoint, DiagnosticsInfo } from '@shared/types/ipc'
import { Badge, Card } from './ui'
import { TelemetryChart } from './telemetry-chart'
import { DEVICE_STATUS_LABELS, DEVICE_STATUS_TONES } from '../lib/device-status'
import { METRIC_LABELS, METRIC_UNITS, telemetryValues } from '../lib/telemetry'
import { formatRelativeTime } from '../lib/format'

export const StatDevicesWidget = memo(function StatDevicesWidget({ devices }: { devices: DeviceRecord[] }): React.JSX.Element {
  const online = devices.filter((d) => d.status === 'online').length
  return (
    <Card className="flex h-full items-center gap-3 p-4">
      <span className="flex size-10 items-center justify-center rounded-lg bg-accent-soft text-accent"><Cpu size={19} /></span>
      <div>
        <p className="text-[11px] tracking-wide text-muted uppercase">Appareils</p>
        <p className="text-xl font-semibold">{devices.length}</p>
        <p className="text-[11px] text-muted">{online} en ligne</p>
      </div>
    </Card>
  )
})

export const StatMqttWidget = memo(function StatMqttWidget({ diagnostics }: { diagnostics: DiagnosticsInfo | null }): React.JSX.Element {
  const status = diagnostics?.mqttStatus ?? 'not-configured'
  const labels: Record<string, string> = { 'not-configured': 'Non configure', disconnected: 'Deconnecte', connecting: 'Connexion...', connected: 'Connecte', reconnecting: 'Reconnexion...', error: 'Erreur' }
  const tone = status === 'connected' ? 'success' : status === 'error' ? 'danger' : 'warning'
  return (
    <Card className="flex h-full items-center gap-3 p-4">
      <span className="flex size-10 items-center justify-center rounded-lg bg-accent-soft text-accent"><RadioTower size={19} /></span>
      <div>
        <p className="text-[11px] tracking-wide text-muted uppercase">Broker MQTT</p>
        <div className="mt-1"><Badge tone={tone as 'success' | 'danger' | 'warning'}>{labels[status] ?? status}</Badge></div>
        <p className="mt-1 text-[11px] text-muted">{diagnostics?.mqtt.receivedMessages ?? 0} messages recus</p>
      </div>
    </Card>
  )
})

export const DeviceStatusWidget = memo(function DeviceStatusWidget({ devices }: { devices: DeviceRecord[] }): React.JSX.Element {
  return (
    <Card className="flex h-full flex-col overflow-hidden">
      <div className="border-b border-border px-4 py-3">
        <p className="text-sm font-medium">Appareils en direct</p>
        <p className="text-[11px] text-muted">Etat et derniere communication</p>
      </div>
      <div className="min-h-0 flex-1 overflow-auto">
        {devices.length === 0 ? <p className="px-4 py-6 text-center text-xs text-muted">Aucun appareil detecte.</p> : (
          <ul className="divide-y divide-border">
            {devices.slice(0, 12).map((device) => (
              <li key={device.id} className="flex items-center justify-between gap-2 px-4 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium">{device.name}</p>
                  <p className="truncate text-[11px] text-muted">{device.lastSeenAt ? `Vu ${formatRelativeTime(device.lastSeenAt)}` : 'Aucune communication'}</p>
                </div>
                <Badge tone={DEVICE_STATUS_TONES[device.status]}>{DEVICE_STATUS_LABELS[device.status]}</Badge>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  )
})

export const MetricWidget = memo(function MetricWidget({ config, devices }: { config: DashboardWidgetConfig; devices: DeviceRecord[] }): React.JSX.Element {
  const device = devices.find((d) => d.id === config.deviceId)
  const values = device ? telemetryValues(device) : {}
  const key = config.metricKey ?? ''
  const value = key ? values[key] : undefined
  const label = config.title || (key ? (METRIC_LABELS[key] ?? key) : 'Mesure')
  const unit = key ? (METRIC_UNITS[key] ?? '') : ''
  const precision = key === 'temperature' || key === 'humidity' ? 1 : 0
  return (
    <Card className="flex h-full flex-col justify-center p-4">
      <p className="text-[11px] tracking-wide text-muted uppercase truncate">{label}</p>
      <p className="mt-1 truncate text-[11px] text-muted">{device?.name ?? 'Aucun appareil selectionne'}</p>
      <p className="mt-2 text-2xl font-semibold tabular-nums text-primary">
        {typeof value === 'number' ? value.toFixed(precision) : '--'}
        {typeof value === 'number' && unit ? <span className="ml-1 text-sm font-medium text-muted">{unit}</span> : null}
      </p>
    </Card>
  )
})

export const TelemetryChartWidget = memo(function TelemetryChartWidget({ config, devices }: { config: DashboardWidgetConfig; devices: DeviceRecord[] }): React.JSX.Element {
  const device = devices.find((d) => d.id === config.deviceId)
  const key = config.metricKey ?? 'temperature'
  const [points, setPoints] = useState<TelemetryPoint[]>([])
  useEffect(() => {
    if (!config.deviceId) { setPoints([]); return }
    let active = true
    const load = (): void => { void window.nexus.history.getDevice(config.deviceId!, 24).then((result) => { if (active && result.ok) setPoints(result.data) }) }
    load()
    const timer = setInterval(load, 30000)
    return () => { active = false; clearInterval(timer) }
  }, [config.deviceId])
  const label = config.title || (METRIC_LABELS[key] ?? key)
  const unit = METRIC_UNITS[key] ?? ''
  const precision = key === 'temperature' || key === 'humidity' ? 1 : 0
  return (
    <Card className="flex h-full flex-col overflow-hidden p-3">
      <p className="mb-2 truncate text-[11px] text-muted">{device ? `${device.name} - ${label}` : 'Selectionnez un appareil'}</p>
      <div className="min-h-0 flex-1"><TelemetryChart points={points} metricKey={key} label={label} unit={unit} precision={precision} /></div>
    </Card>
  )
})

export const MissingWidget = memo(function MissingWidget(): React.JSX.Element {
  return <Card className="flex h-full items-center justify-center p-4 text-xs text-muted"><span className="inline-flex items-center gap-2"><Activity size={14} /> Widget indisponible</span></Card>
})

