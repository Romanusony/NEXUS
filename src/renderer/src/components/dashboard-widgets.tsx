import { memo, useEffect, useState } from 'react'
import {
  Activity,
  Cpu,
  ImageOff,
  Loader2,
  RadioTower,
  Send
} from 'lucide-react'
import type { DashboardWidgetConfig } from '@shared/types/dashboard'
import type { DeviceRecord } from '@shared/types/project'
import type { DiagnosticsInfo, TelemetryPoint } from '@shared/types/ipc'
import { Badge, Button, Card } from './ui'
import { ConfirmDialog } from './confirm-dialog'
import { TelemetryChart } from './telemetry-chart'
import { DEVICE_STATUS_LABELS, DEVICE_STATUS_TONES } from '../lib/device-status'
import {
  deviceCommands,
  deviceMetricValues,
  metricLabel,
  metricPrecision,
  metricUnit
} from '../lib/telemetry'
import { errorMessage } from '../lib/api'
import { formatRelativeTime } from '../lib/format'
import {
  MQTT_STATUS_LABELS,
  resolveWidgetMetric,
  safeImageUrl,
  type WidgetTone
} from '../lib/widget-data'

export interface WidgetRenderProps {
  config: DashboardWidgetConfig
  devices: DeviceRecord[]
  diagnostics: DiagnosticsInfo | null
}

const TONE_TEXT: Record<WidgetTone, string> = {
  accent: 'text-accent',
  success: 'text-success',
  warning: 'text-warning',
  danger: 'text-danger'
}

const TONE_BG: Record<WidgetTone, string> = {
  accent: 'bg-accent',
  success: 'bg-success',
  warning: 'bg-warning',
  danger: 'bg-danger'
}

const TONE_STROKE: Record<WidgetTone, string> = {
  accent: 'stroke-accent',
  success: 'stroke-success',
  warning: 'stroke-warning',
  danger: 'stroke-danger'
}

function metricSnapshot(props: WidgetRenderProps): string {
  const metric = resolveWidgetMetric(props.config, props.devices, props.diagnostics)
  return [
    metric.label,
    metric.deviceName,
    metric.text,
    metric.unit,
    metric.tone,
    metric.precision
  ].join('|')
}

function sameMetricProps(previous: WidgetRenderProps, next: WidgetRenderProps): boolean {
  if (previous.config !== next.config) return false
  return metricSnapshot(previous) === metricSnapshot(next)
}

function deviceCountsSnapshot(props: WidgetRenderProps): string {
  const online = props.devices.filter((device) => device.status === 'online').length
  return `${props.devices.length}|${online}`
}

function sameDeviceCounts(previous: WidgetRenderProps, next: WidgetRenderProps): boolean {
  return deviceCountsSnapshot(previous) === deviceCountsSnapshot(next)
}

function mqttSnapshot(props: WidgetRenderProps): string {
  return `${props.diagnostics?.mqttStatus ?? 'not-configured'}|${
    props.diagnostics?.mqtt.receivedMessages ?? 0
  }`
}

function sameMqtt(previous: WidgetRenderProps, next: WidgetRenderProps): boolean {
  return mqttSnapshot(previous) === mqttSnapshot(next)
}

function sameConfig(previous: WidgetRenderProps, next: WidgetRenderProps): boolean {
  return previous.config === next.config
}

function commandSnapshot(props: WidgetRenderProps): string {
  const device = props.devices.find((entry) => entry.id === props.config.deviceId)
  const commands = device ? deviceCommands(device) : []
  return [
    props.config.command ?? '',
    JSON.stringify(props.config.commandValue ?? null),
    device?.name ?? '',
    commands.map((command) => `${command.key}:${command.label}:${command.kind}`).join(',')
  ].join('|')
}

function sameCommandProps(previous: WidgetRenderProps, next: WidgetRenderProps): boolean {
  if (previous.config !== next.config) return false
  return commandSnapshot(previous) === commandSnapshot(next)
}

function chartSnapshot(props: WidgetRenderProps): string {
  const device = props.devices.find((entry) => entry.id === props.config.deviceId)
  const definition = device
    ? deviceMetricValues(device).find((metric) => metric.key === props.config.metricKey)
    : undefined
  return [
    device?.name ?? '',
    props.config.metricKey ?? '',
    definition?.label ?? '',
    definition?.unit ?? '',
    definition?.precision ?? ''
  ].join('|')
}

function sameChartProps(previous: WidgetRenderProps, next: WidgetRenderProps): boolean {
  if (previous.config !== next.config) return false
  return chartSnapshot(previous) === chartSnapshot(next)
}

export const StatDevicesWidget = memo(function StatDevicesWidget({
  devices
}: WidgetRenderProps): React.JSX.Element {
  const online = devices.filter((device) => device.status === 'online').length
  return (
    <Card className="flex h-full items-center gap-3 p-4">
      <span className="flex size-10 items-center justify-center rounded-lg bg-accent-soft text-accent">
        <Cpu size={19} />
      </span>
      <div>
        <p className="text-[11px] tracking-wide text-muted uppercase">Appareils</p>
        <p className="text-xl font-semibold">{devices.length}</p>
        <p className="text-[11px] text-muted">{online} en ligne</p>
      </div>
    </Card>
  )
}, sameDeviceCounts)

export const StatMqttWidget = memo(function StatMqttWidget({
  diagnostics
}: WidgetRenderProps): React.JSX.Element {
  const status = diagnostics?.mqttStatus ?? 'not-configured'
  const tone =
    status === 'connected' ? 'success' : status === 'error' ? 'danger' : 'warning'
  return (
    <Card className="flex h-full items-center gap-3 p-4">
      <span className="flex size-10 items-center justify-center rounded-lg bg-accent-soft text-accent">
        <RadioTower size={19} />
      </span>
      <div>
        <p className="text-[11px] tracking-wide text-muted uppercase">Broker MQTT</p>
        <div className="mt-1">
          <Badge tone={tone}>{MQTT_STATUS_LABELS[status] ?? status}</Badge>
        </div>
        <p className="mt-1 text-[11px] text-muted">
          {diagnostics?.mqtt.receivedMessages ?? 0} messages recus
        </p>
      </div>
    </Card>
  )
}, sameMqtt)

export const DeviceStatusWidget = memo(function DeviceStatusWidget({
  devices
}: WidgetRenderProps): React.JSX.Element {
  return (
    <Card className="flex h-full flex-col overflow-hidden">
      <div className="border-b border-border px-4 py-3">
        <p className="text-sm font-medium">Appareils en direct</p>
        <p className="text-[11px] text-muted">Etat et derniere communication</p>
      </div>
      <div className="min-h-0 flex-1 overflow-auto">
        {devices.length === 0 ? (
          <p className="px-4 py-6 text-center text-xs text-muted">Aucun appareil detecte.</p>
        ) : (
          <ul className="divide-y divide-border">
            {devices.slice(0, 12).map((device) => (
              <li key={device.id} className="flex items-center justify-between gap-2 px-4 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium">{device.name}</p>
                  <p className="truncate text-[11px] text-muted">
                    {device.lastSeenAt
                      ? `Vu ${formatRelativeTime(device.lastSeenAt)}`
                      : 'Aucune communication'}
                  </p>
                </div>
                <Badge tone={DEVICE_STATUS_TONES[device.status]}>
                  {DEVICE_STATUS_LABELS[device.status]}
                </Badge>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  )
})

function MetricWidgetView(props: WidgetRenderProps): React.JSX.Element {
  const metric = resolveWidgetMetric(props.config, props.devices, props.diagnostics)
  const compact = props.config.variant === 'compact'
  return (
    <Card className={`flex h-full flex-col justify-center ${compact ? 'p-3' : 'p-4'}`}>
      <p className="truncate text-[11px] tracking-wide text-muted uppercase" title={metric.label}>
        {metric.label}
      </p>
      <p className="mt-1 truncate text-[11px] text-muted" title={metric.deviceName}>
        {metric.deviceName}
      </p>
      <p
        className={`mt-2 truncate font-semibold tabular-nums ${TONE_TEXT[metric.tone]} ${
          compact ? 'text-xl' : 'text-2xl'
        }`}
      >
        {metric.text}
        {metric.value !== null && metric.unit ? (
          <span className="ml-1 text-sm font-medium text-muted">{metric.unit}</span>
        ) : null}
      </p>
    </Card>
  )
}

export const MetricWidget = memo(MetricWidgetView, sameMetricProps)

function GaugeWidgetView(props: WidgetRenderProps): React.JSX.Element {
  const metric = resolveWidgetMetric(props.config, props.devices, props.diagnostics)
  const min = props.config.min ?? 0
  const max = props.config.max ?? 100
  const span = max - min || 1
  const ratio =
    metric.value === null ? 0 : Math.min(1, Math.max(0, (metric.value - min) / span))
  const arcLength = 157
  return (
    <Card className="flex h-full flex-col items-center justify-center p-3">
      <p className="max-w-full truncate text-[11px] tracking-wide text-muted uppercase">
        {metric.label}
      </p>
      <svg
        viewBox="0 0 120 74"
        role="img"
        aria-label={`${metric.label} : ${metric.text}${metric.unit ? ` ${metric.unit}` : ''}`}
        className="mt-1 w-full max-w-44"
      >
        <path
          d="M 12 62 A 48 48 0 0 1 108 62"
          fill="none"
          className="stroke-border"
          strokeWidth="10"
          strokeLinecap="round"
        />
        <path
          d="M 12 62 A 48 48 0 0 1 108 62"
          fill="none"
          className={TONE_STROKE[metric.tone]}
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={`${(ratio * arcLength).toFixed(1)} ${arcLength}`}
        />
        <text x="60" y="50" textAnchor="middle" className="fill-text text-[16px] font-semibold">
          {metric.text}
        </text>
        {metric.unit ? (
          <text x="60" y="64" textAnchor="middle" className="fill-muted text-[8px]">
            {metric.unit}
          </text>
        ) : null}
      </svg>
      <p className="max-w-full truncate text-[11px] text-muted">{metric.deviceName}</p>
      <p className="mt-0.5 text-[10px] text-muted">
        {min} – {max}
      </p>
    </Card>
  )
}

export const GaugeWidget = memo(GaugeWidgetView, sameMetricProps)

function IndicatorWidgetView(props: WidgetRenderProps): React.JSX.Element {
  const metric = resolveWidgetMetric(props.config, props.devices, props.diagnostics)
  const threshold =
    props.config.danger !== undefined
      ? `Danger à ${props.config.danger}`
      : props.config.warning !== undefined
        ? `Alerte à ${props.config.warning}`
        : 'En direct'
  return (
    <Card className="flex h-full items-center gap-3 p-4">
      <span className={`size-3 shrink-0 rounded-full ${TONE_BG[metric.tone]}`} />
      <div className="min-w-0">
        <p className="truncate text-sm font-medium" title={metric.label}>
          {metric.label}
        </p>
        <p className="truncate text-[11px] text-muted">
          {metric.deviceName} · {threshold}
        </p>
      </div>
      <p
        className={`ml-auto shrink-0 text-lg font-semibold tabular-nums ${TONE_TEXT[metric.tone]}`}
      >
        {metric.text}
        {metric.value !== null && metric.unit ? (
          <span className="ml-1 text-[11px] font-medium text-muted">{metric.unit}</span>
        ) : null}
      </p>
    </Card>
  )
}

export const IndicatorWidget = memo(IndicatorWidgetView, sameMetricProps)

export const TelemetryChartWidget = memo(function TelemetryChartWidget(
  props: WidgetRenderProps
): React.JSX.Element {
  const device = props.devices.find((entry) => entry.id === props.config.deviceId)
  const key = props.config.metricKey ?? 'temperature'
  const deviceId = props.config.deviceId
  const [series, setSeries] = useState<{ deviceId: string | null; points: TelemetryPoint[] }>({
    deviceId: null,
    points: []
  })
  const points = series.deviceId === deviceId ? series.points : []
  useEffect(() => {
    if (!deviceId) return
    let active = true
    const load = (): void => {
      void window.nexus.history.getDevice(deviceId, 24).then((result) => {
        if (active && result.ok) setSeries({ deviceId, points: result.data })
      })
    }
    load()
    const timer = setInterval(load, 30000)
    return () => {
      active = false
      clearInterval(timer)
    }
  }, [deviceId])

  const definition = device
    ? (deviceMetricValues(device).find((metric) => metric.key === key) ?? undefined)
    : undefined
  const label = props.config.title || metricLabel(key, definition)
  const unit = props.config.unit ?? metricUnit(key, definition)
  const precision = props.config.precision ?? metricPrecision(key, definition)
  return (
    <Card className="flex h-full flex-col overflow-hidden p-3">
      <p className="mb-2 truncate text-[11px] text-muted">
        {device ? `${device.name} - ${label}` : 'Selectionnez un appareil'}
      </p>
      <div className="min-h-0 flex-1">
        <TelemetryChart
          points={points}
          metricKey={key}
          label={label}
          unit={unit}
          precision={precision}
        />
      </div>
    </Card>
  )
}, sameChartProps)

function tableSnapshot(props: WidgetRenderProps): string {
  const device = props.devices.find((entry) => entry.id === props.config.deviceId)
  if (!device) return 'none'
  const rows = deviceMetricValues(device)
  const selected = props.config.metrics?.length
    ? rows.filter((row) => props.config.metrics?.includes(row.key))
    : rows
  return `${device.name}|${selected.map((row) => `${row.key}:${row.value}`).join(',')}`
}

function sameTableProps(previous: WidgetRenderProps, next: WidgetRenderProps): boolean {
  if (previous.config !== next.config) return false
  return tableSnapshot(previous) === tableSnapshot(next)
}

function TableWidgetView(props: WidgetRenderProps): React.JSX.Element {
  const device = props.devices.find((entry) => entry.id === props.config.deviceId)
  const rows = device ? deviceMetricValues(device) : []
  const selected = props.config.metrics?.length
    ? rows.filter((row) => props.config.metrics?.includes(row.key))
    : rows
  return (
    <Card className="flex h-full flex-col overflow-hidden">
      <div className="border-b border-border px-4 py-3">
        <p className="truncate text-sm font-medium">{props.config.title || 'Tableau des mesures'}</p>
        <p className="truncate text-[11px] text-muted">
          {device?.name ?? 'Aucun appareil sélectionné'}
        </p>
      </div>
      <div className="min-h-0 flex-1 overflow-auto">
        {selected.length === 0 ? (
          <p className="px-4 py-6 text-center text-xs text-muted">Aucune mesure disponible.</p>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="text-[10px] tracking-wide text-muted uppercase">
              <tr>
                <th className="px-4 py-2 font-medium">Mesure</th>
                <th className="px-4 py-2 text-right font-medium">Valeur</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {selected.map((row) => (
                <tr key={row.key}>
                  <td className="px-4 py-2 text-muted">{row.label}</td>
                  <td className="px-4 py-2 text-right font-medium tabular-nums">
                    {row.value === null ? '--' : row.value.toFixed(row.precision)}
                    {row.value !== null && row.unit ? (
                      <span className="ml-1 text-[10px] text-muted">{row.unit}</span>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </Card>
  )
}

export const TableWidget = memo(TableWidgetView, sameTableProps)

export const ImageWidget = memo(function ImageWidget({
  config
}: WidgetRenderProps): React.JSX.Element {
  const url = safeImageUrl(config.imageUrl)
  const caption = config.caption || config.title
  if (!url) {
    return (
      <Card className="flex h-full flex-col items-center justify-center gap-2 p-4 text-center">
        <ImageOff size={20} className="text-muted" />
        <p className="text-xs text-muted">Image invalide ou non renseignée.</p>
        <p className="text-[10px] text-muted">Seules les URL http(s) sont acceptées.</p>
      </Card>
    )
  }
  return (
    <Card className="flex h-full flex-col overflow-hidden">
      <img
        src={url}
        alt={caption || 'Image du widget'}
        loading="lazy"
        referrerPolicy="no-referrer"
        className="min-h-0 w-full flex-1 object-cover"
      />
      {caption ? (
        <p className="truncate border-t border-border px-3 py-2 text-[11px] text-muted">
          {caption}
        </p>
      ) : null}
    </Card>
  )
}, sameConfig)

export const CommandWidget = memo(function CommandWidget({
  config,
  devices
}: WidgetRenderProps): React.JSX.Element {
  const device = devices.find((entry) => entry.id === config.deviceId)
  const commands = device ? deviceCommands(device) : []
  const definition = commands.find((command) => command.key === config.command)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState<{
    tone: 'success' | 'danger'
    message: string
  } | null>(null)

  const label = config.title?.trim() || definition?.label || config.command || 'Commande'
  const kind =
    definition?.kind ??
    (typeof config.commandValue === 'boolean'
      ? 'boolean'
      : typeof config.commandValue === 'number'
        ? 'number'
        : 'action')
  const args: Record<string, unknown> =
    kind === 'action'
      ? {}
      : { value: config.commandValue ?? (kind === 'boolean' ? false : 0) }

  const send = async (): Promise<void> => {
    if (!device || !config.command) return
    setBusy(true)
    setFeedback(null)
    try {
      const result = await window.nexus.mqtt.sendCommand({
        deviceId: device.mqttClientId,
        command: config.command,
        args
      })
      if (!result.ok) throw new Error(result.error.message)
      setFeedback(
        result.data.ok
          ? { tone: 'success', message: 'Commande acquittée par l’appareil.' }
          : {
              tone: 'danger',
              message: `Commande refusée : ${result.data.error ?? 'erreur de l’appareil'}`
            }
      )
    } catch (cause) {
      setFeedback({ tone: 'danger', message: errorMessage(cause) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card className="flex h-full flex-col justify-center gap-2 p-4">
      <p className="truncate text-[11px] tracking-wide text-muted uppercase">
        {device?.name ?? 'Aucun appareil sélectionné'}
      </p>
      <Button
        variant="primary"
        disabled={!device || !definition || busy}
        onClick={() => {
          if (config.confirm === false) void send()
          else setConfirmOpen(true)
        }}
      >
        {busy ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
        {label}
      </Button>
      {device && !definition ? (
        <p className="text-[10px] text-warning">
          Cette commande n’est pas annoncée par l’appareil.
        </p>
      ) : null}
      {feedback ? (
        <p
          role="status"
          className={`text-[11px] ${feedback.tone === 'success' ? 'text-success' : 'text-danger'}`}
        >
          {feedback.message}
        </p>
      ) : null}
      <ConfirmDialog
        open={confirmOpen}
        title={`Envoyer « ${label} » ?`}
        description={`La commande sera publiée vers ${device?.name ?? 'l’appareil'} et attend un acquittement MQTT.`}
        confirmLabel="Envoyer"
        onClose={() => setConfirmOpen(false)}
        onConfirm={send}
      />
    </Card>
  )
}, sameCommandProps)

export const MissingWidget = memo(function MissingWidget(): React.JSX.Element {
  return (
    <Card className="flex h-full items-center justify-center p-4 text-xs text-muted">
      <span className="inline-flex items-center gap-2">
        <Activity size={14} /> Widget indisponible
      </span>
    </Card>
  )
})
