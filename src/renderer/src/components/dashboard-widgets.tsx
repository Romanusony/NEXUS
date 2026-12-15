import { memo, useEffect, useState } from 'react'
import { useI18n } from '../hooks/use-i18n'
import {
  Activity,
  Cpu,
  ImageOff,
  Lightbulb,
  Loader2,
  Power,
  RadioTower,
  Send
} from 'lucide-react'
import type { DashboardWidgetConfig } from '@shared/types/dashboard'
import type { DeviceRecord } from '@shared/types/project'
import type { DiagnosticsInfo, TelemetryPoint } from '@shared/types/ipc'
import type { Settings } from '@shared/schemas/settings'
import { Badge, Button, Card } from './ui'
import { ConfirmDialog } from './confirm-dialog'
import { TelemetryChart } from './telemetry-chart'
import { DEVICE_STATUS_KEYS, DEVICE_STATUS_TONES } from '../lib/device-status'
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
  MQTT_STATUS_KEYS,
  resolveWidgetMetric,
  safeImageUrl,
  type WidgetTone
} from '../lib/widget-data'

export interface WidgetRenderProps {
  config: DashboardWidgetConfig
  devices: DeviceRecord[]
  diagnostics: DiagnosticsInfo | null
  wledStrips?: Settings['wledStrips']
  wledGroups?: Settings['wledGroups']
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
  const { t } = useI18n()
  const online = devices.filter((device) => device.status === 'online').length
  return (
    <Card className="flex h-full flex-col items-center justify-center gap-1 p-3 text-center">
      <span className="flex size-10 items-center justify-center rounded-lg bg-accent-soft text-accent">
        <Cpu size={19} />
      </span>
      <div className="min-w-0 max-w-full">
        <p className="dashboard-widget-label tracking-wide text-muted uppercase">{t("nav.devices")}</p>
        <p className="dashboard-widget-value font-semibold">{devices.length}</p>
        <p className="dashboard-widget-secondary text-muted">{t('dashboard.devicesOnline').replace('{count}', String(online))}</p>
      </div>
    </Card>
  )
}, sameDeviceCounts)

export const StatMqttWidget = memo(function StatMqttWidget({
  diagnostics
}: WidgetRenderProps): React.JSX.Element {
  const { t } = useI18n()
  const status = diagnostics?.mqttStatus ?? 'not-configured'
  const tone =
    status === 'connected' ? 'success' : status === 'error' ? 'danger' : 'warning'
  return (
    <Card className="flex h-full flex-col items-center justify-center gap-1 p-3 text-center">
      <span className="flex size-10 items-center justify-center rounded-lg bg-accent-soft text-accent">
        <RadioTower size={19} />
      </span>
      <div>
        <p className="dashboard-widget-label tracking-wide text-muted uppercase">MQTT</p>
        <div className="mt-1">
          <span className="dashboard-widget-scaled-control"><Badge tone={tone}>{t(MQTT_STATUS_KEYS[status] ?? status)}</Badge></span>
        </div>
        <p className="dashboard-widget-secondary mt-1 text-muted">
          {diagnostics?.mqtt.receivedMessages ?? 0} {t('dashboard.mqttMessages')}
        </p>
      </div>
    </Card>
  )
}, sameMqtt)

export const DeviceStatusWidget = memo(function DeviceStatusWidget({
  devices
}: WidgetRenderProps): React.JSX.Element {
  const { t } = useI18n()
  return (
    <Card className="flex h-full flex-col overflow-hidden">
      <div className="border-b border-border px-4 py-3">
        <p className="dashboard-widget-text font-medium">{t("device.live")}</p>
        <p className="dashboard-widget-small text-muted">{t("dashboard.liveDesc")}</p>
      </div>
      <div className="min-h-0 flex-1 overflow-auto">
        {devices.length === 0 ? (
          <p className="dashboard-widget-text px-4 py-6 text-center text-muted">{t("devices.empty")}</p>
        ) : (
          <ul className="divide-y divide-border">
            {devices.slice(0, 12).map((device) => (
              <li key={device.id} className="flex items-center justify-between gap-2 px-4 py-2.5">
                <div className="min-w-0">
                  <p className="dashboard-widget-text truncate font-medium">{device.name}</p>
                  <p className="dashboard-widget-small truncate text-muted">
                    {device.lastSeenAt
                      ? `Vu ${formatRelativeTime(device.lastSeenAt)}`
                      : t('device.noConnection')}
                  </p>
                </div>
                <span className="dashboard-widget-scaled-control"><Badge tone={DEVICE_STATUS_TONES[device.status]}>
                  {t(DEVICE_STATUS_KEYS[device.status])}
                </Badge></span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  )
})

function MetricWidgetView(props: WidgetRenderProps): React.JSX.Element {
  const { t } = useI18n()
  const metric = resolveWidgetMetric(props.config, props.devices, props.diagnostics)
  const compact = props.config.variant === 'compact'
  return (
    <Card className={`flex h-full flex-col items-center justify-center text-center ${compact ? 'p-2' : 'p-3'}`}>
      <p className="dashboard-widget-label max-w-full truncate tracking-wide text-muted uppercase" title={metric.labelKey ? t(metric.labelKey) : metric.label}>
        {metric.labelKey ? t(metric.labelKey) : metric.label}
      </p>
      <p className="dashboard-widget-secondary mt-1 max-w-full truncate text-muted" title={metric.deviceNameKey ? t(metric.deviceNameKey) : metric.deviceName}>
        {metric.deviceNameKey ? t(metric.deviceNameKey) : metric.deviceName}
      </p>
      <p
        className={`dashboard-widget-value mt-1 max-w-full truncate font-semibold tabular-nums ${TONE_TEXT[metric.tone]} ${compact ? 'dashboard-widget-value-compact' : ''}`}
      >
        {metric.text}
        {metric.value !== null && metric.unit ? (
          <span className="dashboard-widget-unit ml-1 font-medium text-muted">{metric.unit}</span>
        ) : null}
      </p>
    </Card>
  )
}

export const MetricWidget = memo(MetricWidgetView, sameMetricProps)

function GaugeWidgetView(props: WidgetRenderProps): React.JSX.Element {
  const { t } = useI18n()
  const metric = resolveWidgetMetric(props.config, props.devices, props.diagnostics)
  const min = props.config.min ?? 0
  const max = props.config.max ?? 100
  const span = max - min || 1
  const ratio =
    metric.value === null ? 0 : Math.min(1, Math.max(0, (metric.value - min) / span))
  const arcLength = 157
  return (
    <Card className="flex h-full flex-col items-center justify-center p-3">
      <p className="dashboard-widget-label max-w-full truncate tracking-wide text-muted uppercase">
        {metric.label}
      </p>
      <svg
        viewBox="0 0 120 74"
        role="img"
        aria-label={`${metric.label} : ${metric.text}${metric.unit ? ` ${metric.unit}` : ''}`}
        className="mt-1 max-h-[72%] w-full"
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
        <text x="60" y="50" textAnchor="middle" className="fill-text font-semibold" style={{ fontSize: 'clamp(16px, min(12cqw, 22cqh), 36px)' }}>
          {metric.text}
        </text>
        {metric.unit ? (
          <text x="60" y="64" textAnchor="middle" className="fill-muted" style={{ fontSize: 'clamp(8px, min(6cqw, 11cqh), 18px)' }}>
            {metric.unit}
          </text>
        ) : null}
      </svg>
      <p className="dashboard-widget-secondary max-w-full truncate text-muted">{metric.deviceNameKey ? t(metric.deviceNameKey) : metric.deviceName}</p>
      <p className="dashboard-widget-small mt-0.5 text-muted">
        {min} – {max}
      </p>
    </Card>
  )
}

export const GaugeWidget = memo(GaugeWidgetView, sameMetricProps)

function IndicatorWidgetView(props: WidgetRenderProps): React.JSX.Element {
  const { t } = useI18n()
  const metric = resolveWidgetMetric(props.config, props.devices, props.diagnostics)
  const threshold =
    props.config.danger !== undefined
      ? `Danger à ${props.config.danger}`
      : props.config.warning !== undefined
        ? `Alerte à ${props.config.warning}`
        : t('widget.live')
  return (
    <Card className="flex h-full flex-col items-center justify-center gap-2 p-3 text-center">
      <span className={`size-3 shrink-0 rounded-full ${TONE_BG[metric.tone]}`} />
      <div className="min-w-0 max-w-full">
        <p className="dashboard-widget-label truncate font-medium" title={metric.labelKey ? t(metric.labelKey) : metric.label}>
          {metric.labelKey ? t(metric.labelKey) : metric.label}
        </p>
        <p className="dashboard-widget-secondary truncate text-muted">
          {metric.deviceNameKey ? t(metric.deviceNameKey) : metric.deviceName} · {threshold}
        </p>
      </div>
      <p
        className={`dashboard-widget-value max-w-full truncate font-semibold tabular-nums ${TONE_TEXT[metric.tone]}`}
      >
        {metric.text}
        {metric.value !== null && metric.unit ? (
          <span className="dashboard-widget-unit ml-1 font-medium text-muted">{metric.unit}</span>
        ) : null}
      </p>
    </Card>
  )
}

export const IndicatorWidget = memo(IndicatorWidgetView, sameMetricProps)

export const TelemetryChartWidget = memo(function TelemetryChartWidget(
  props: WidgetRenderProps
): React.JSX.Element {
  const { t } = useI18n()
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
      <p className="dashboard-widget-small mb-2 truncate text-muted">
        {device ? `${device.name} - ${label}` : t('widget.selectDevice')}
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
  const { t } = useI18n()
  const device = props.devices.find((entry) => entry.id === props.config.deviceId)
  const rows = device ? deviceMetricValues(device) : []
  const selected = props.config.metrics?.length
    ? rows.filter((row) => props.config.metrics?.includes(row.key))
    : rows
  return (
    <Card className="flex h-full flex-col overflow-hidden">
      <div className="border-b border-border px-4 py-3">
        <p className="dashboard-widget-text truncate font-medium">{props.config.title || t('dashboard.metricsTable')}</p>
        <p className="dashboard-widget-small truncate text-muted">
          {device?.name ?? t('widget.noDeviceSelected')}
        </p>
      </div>
      <div className="min-h-0 flex-1 overflow-auto">
        {selected.length === 0 ? (
          <p className="dashboard-widget-text px-4 py-6 text-center text-muted">{t("device.noMetrics")}</p>
        ) : (
          <table className="dashboard-widget-text w-full text-left">
            <thead className="dashboard-widget-small tracking-wide text-muted uppercase">
              <tr>
                <th className="px-4 py-2 font-medium">{t("alerts.metric")}</th>
                <th className="px-4 py-2 text-right font-medium">{t("alerts.value")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {selected.map((row) => (
                <tr key={row.key}>
                  <td className="px-4 py-2 text-muted">{row.label}</td>
                  <td className="px-4 py-2 text-right font-medium tabular-nums">
                    {row.value === null ? '--' : row.value.toFixed(row.precision)}
                    {row.value !== null && row.unit ? (
                      <span className="dashboard-widget-small ml-1 text-muted">{row.unit}</span>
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
  const { t } = useI18n()
  const url = safeImageUrl(config.imageUrl)
  const caption = config.caption || config.title
  if (!url) {
    return (
      <Card className="flex h-full flex-col items-center justify-center gap-2 p-4 text-center">
        <ImageOff size={20} className="text-muted" />
        <p className="dashboard-widget-text text-muted">{t('widgetEditor.invalidImage')}</p>
        <p className="dashboard-widget-small text-muted">{t('widgetEditor.httpOnly')}</p>
      </Card>
    )
  }
  return (
    <Card className="flex h-full flex-col overflow-hidden">
      <img
        src={url}
        alt={caption || t('widget.imageAlt')}
        loading="lazy"
        referrerPolicy="no-referrer"
        className="min-h-0 w-full flex-1 object-cover"
      />
      {caption ? (
        <p className="dashboard-widget-small truncate border-t border-border px-3 py-2 text-muted">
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
  const { t } = useI18n()
  const device = devices.find((entry) => entry.id === config.deviceId)
  const commands = device ? deviceCommands(device) : []
  const definition = commands.find((command) => command.key === config.command)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState<{
    tone: 'success' | 'danger'
    message: string
  } | null>(null)

  const label = config.title?.trim() || definition?.label || config.command || t('widgetEditor.command')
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
          ? { tone: 'success', message: t('widget.commandAck') }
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
      <p className="dashboard-widget-label truncate tracking-wide text-muted uppercase">
        {device?.name ?? t('widget.noDeviceSelected')}
      </p>
      <Button
        className="dashboard-widget-scaled-control"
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
        <p className="dashboard-widget-small text-warning">
          Cette commande n’est pas annoncée par l’appareil.
        </p>
      ) : null}
      {feedback ? (
        <p
          role="status"
          className={`dashboard-widget-small ${feedback.tone === 'success' ? 'text-success' : 'text-danger'}`}
        >
          {feedback.message}
        </p>
      ) : null}
      <ConfirmDialog
        open={confirmOpen}
        title={`{t('common.send') ?? t('wled.applyAll')} « ${label} » ?`}
        description={t('widget.commandConfirm').replace('{device}', device?.name ?? t('widget.theDevice'))}
        confirmLabel={t('common.send')}
        onClose={() => setConfirmOpen(false)}
        onConfirm={send}
      />
    </Card>
  )
}, sameCommandProps)

export function WledControlWidget({ config, wledStrips = [], wledGroups = [] }: WidgetRenderProps): React.JSX.Element {
  const { t } = useI18n()
  const [color, setColor] = useState('#22d3ee')
  const [brightness, setBrightness] = useState(180)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  const targets = config.wledTargetType === 'group'
    ? wledStrips.filter((strip) => strip.groupId === config.wledTargetId)
    : wledStrips.filter((strip) => strip.id === config.wledTargetId)
  const targetLabel = config.wledTargetType === 'group'
    ? wledGroups.find((group) => group.id === config.wledTargetId)?.name
    : targets[0]?.name

  const send = async (command: { on?: boolean; brightness?: number; color?: string }): Promise<void> => {
    if (!targets.length || busy) return
    setBusy(true)
    setMessage('')
    try {
      const results = await Promise.all(targets.map((strip) =>
        window.nexus.wled.setState({ host: strip.host, ...command })
      ))
      const successful = results.filter((result) => result.ok && result.data.ok).length
      setMessage(successful === targets.length
        ? `Commande envoyée à ${successful} bandeau(x).`
        : `Commande envoyée à ${successful}/${targets.length}. Vérifie les bandeaux en erreur.`)
    } catch (cause) {
      setMessage(errorMessage(cause))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card className="flex h-full flex-col justify-center gap-2 overflow-auto p-3">
      <div className="flex min-w-0 items-center gap-2">
        <Lightbulb className="shrink-0 text-accent" size={17} />
        <div className="min-w-0 flex-1">
          <p className="dashboard-widget-text truncate font-semibold">{config.title || targetLabel || t('widget.wledControl')}</p>
          <p className="dashboard-widget-small truncate text-muted">{targetLabel ?? t('widget.wledTargetUnavailable')} ? {targets.length} {t('widget.wledStripsCount')}</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button className="dashboard-widget-scaled-control" disabled={!targets.length || busy} onClick={() => void send({ on: true })}>
          <Power size={14} />{t('widget.turnOn')}
        </Button>
        <Button className="dashboard-widget-scaled-control" variant="subtle" disabled={!targets.length || busy} onClick={() => void send({ on: false })}>
          <Power size={14} />{t('widget.turnOff')}
        </Button>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <label className="dashboard-widget-small text-muted">{t('wled.color')}
          <input aria-label={t('wled.color')} type="color" value={color} onChange={(event) => setColor(event.target.value)} className="ml-2 h-7 w-10 align-middle" />
        </label>
        <Button className="dashboard-widget-scaled-control" variant="subtle" disabled={!targets.length || busy} onClick={() => void send({ color })}>{t("wled.apply")}</Button>
        <label className="dashboard-widget-small min-w-24 flex-1 text-muted">Luminosité {brightness}
          <input aria-label={t('wled.brightness')} type="range" min="0" max="255" value={brightness} onChange={(event) => setBrightness(Number(event.target.value))} className="mt-1 block w-full" />
        </label>
        <Button className="dashboard-widget-scaled-control" variant="subtle" disabled={!targets.length || busy} onClick={() => void send({ brightness })}>{t('wled.applyBrightness')}</Button>
      </div>
      {message ? <p role="status" className="dashboard-widget-small text-muted">{message}</p> : null}
    </Card>
  )
}

export const MissingWidget = memo(function MissingWidget(): React.JSX.Element {
  return (
    <Card className="dashboard-widget-text flex h-full items-center justify-center p-4 text-muted">
      <span className="inline-flex items-center gap-2">
        <Activity size={14} /> Widget indisponible
      </span>
    </Card>
  )
})
