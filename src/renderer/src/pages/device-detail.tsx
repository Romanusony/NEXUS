import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowLeft,
  Cpu,
  Download,
  Pencil,
  Play,
  Settings2,
  Trash2,
  X
} from 'lucide-react'
import type { MqttDeviceConfig, TelemetryPoint } from '@shared/types/ipc'
import { PageHeader } from '../components/page-header'
import { ConfirmDialog } from '../components/confirm-dialog'
import { DeviceFormModal } from '../components/device-form-modal'
import { DevicePhotoManager } from '../components/device-photo-manager'
import { DeviceAlerts } from '../components/device-alerts'
import { TelemetryChart } from '../components/telemetry-chart'
import { Badge, Button, Card, CardHeader, EmptyState, Toggle } from '../components/ui'
import { DEVICE_STATUS_KEYS, DEVICE_STATUS_TONES } from '../lib/device-status'
import { formatDateTime, formatRelativeTime, formatUptime } from '../lib/format'
import { errorMessage } from '../lib/api'
import {
  deviceCommands,
  deviceMetricValues,
  deviceMetrics,
  deviceWidgets,
  metricLabel,
  metricPrecision,
  metricUnit,
  telemetryValues
} from '../lib/telemetry'
import { useDeviceStore } from '../store/device-store'
import { useI18n } from '../hooks/use-i18n'

const SLIDE_INTERVALS = [3, 5, 10, 15, 30, 60] as const

function parseSettings(draft: string | null): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(draft ?? '{}')
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {}
  } catch {
    return {}
  }
}

function InfoRow({ label, value }: { label: string; value: string }): React.JSX.Element {
  return (
    <div className="rounded-lg border border-border bg-raised/30 px-3 py-2.5">
      <p className="text-[11px] text-muted">{label}</p>
      <p className="mt-0.5 truncate text-xs font-medium" title={value}>
        {value}
      </p>
    </div>
  )
}

export function DeviceDetailPage(): React.JSX.Element {
  const { t } = useI18n()
  const { id = '' } = useParams()
  const navigate = useNavigate()

  const devices = useDeviceStore((state) => state.devices)
  const devicesReady = useDeviceStore((state) => state.ready)
  const devicesError = useDeviceStore((state) => state.error)
  const loadDevices = useDeviceStore((state) => state.load)
  const removeDevice = useDeviceStore((state) => state.remove)

  const [editOpen, setEditOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [config, setConfig] = useState<MqttDeviceConfig | null>(null)
  const [draft, setDraft] = useState<string | null>(null)
  const [configBusy, setConfigBusy] = useState(false)
  const [configError, setConfigError] = useState<string | null>(null)
  const [history, setHistory] = useState<TelemetryPoint[]>([])
  const [historyRange, setHistoryRange] = useState<6 | 24 | 168>(24)
  const [commandValues, setCommandValues] = useState<Record<string, string>>({})
  const [busyCommand, setBusyCommand] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    void loadDevices()
  }, [loadDevices])

  const device = devices.find((item) => item.id === id) ?? null
  const deviceId = device?.id ?? ''

  useEffect(() => {
    if (!deviceId) {
      return
    }

    let active = true
    const refreshConfig = (): void => {
      void window.nexus.mqtt.getDeviceConfig(deviceId).then((result) => {
        if (!active || !result.ok) {
          return
        }
        setConfig(result.data)
        setDraft((current) => current ?? JSON.stringify(result.data.settings, null, 2))
      })
    }
    const refreshHistory = (): void => {
      void window.nexus.history.getDevice(deviceId, historyRange).then((result) => {
        if (active && result.ok) {
          setHistory(result.data)
        }
      })
    }

    refreshConfig()
    refreshHistory()
    const unsubscribe = window.nexus.mqtt.onDeviceUpdate((updated) => {
      if (updated.id !== deviceId) {
        return
      }
      refreshConfig()
      refreshHistory()
    })
    return () => {
      active = false
      unsubscribe()
    }
  }, [deviceId, historyRange])

  if (!devicesReady && !device) {
    if (devicesError) {
      return (
        <Card>
          <EmptyState
            icon={AlertTriangle}
            title={t('device.loadErrorTitle')}
            description={devicesError}
            action={
              <Button variant="primary" onClick={() => void loadDevices(true)}>
                Réessayer
              </Button>
            }
          />
        </Card>
      )
    }
    return (
      <div className="flex items-center gap-2 text-sm text-muted">
        <span className="size-2 animate-pulse rounded-full bg-accent" />
        Chargement de l’appareil…
      </div>
    )
  }

  if (!device) {
    return (
      <Card>
        <EmptyState
          icon={Cpu}
          title={t('device.notFoundTitle')}
          description={t('device.notFoundDesc')}
          action={
            <Button variant="primary" onClick={() => navigate('/devices')}>
              <ArrowLeft size={15} />
              {t('devices.backToList')}
            </Button>
          }
        />
      </Card>
    )
  }

  const state = device.lastState ?? {}
  const values = telemetryValues(device)
  const metrics = deviceMetricValues(device)
  const commands = deviceCommands(device)
  const widgets = deviceWidgets(device)
  const isPhotoFrame =
    widgets.includes('photo-frame') ||
    'photos_count' in values ||
    (device.model ?? '').toLowerCase().includes('photo')
  const configSettings = parseSettings(draft)
  const rssi = typeof state.rssi === 'number' ? state.rssi : null
  const uptime = typeof state.uptime === 'number' ? state.uptime : null

  const brightness =
    typeof configSettings.brightness_pct === 'number'
      ? configSettings.brightness_pct
      : typeof values.brightness === 'number'
        ? values.brightness
        : 70
  const slideInterval =
    typeof configSettings.slide_interval_seconds === 'number'
      ? configSettings.slide_interval_seconds
      : typeof values.slide_interval_s === 'number'
        ? values.slide_interval_s
        : 10
  const slideshow =
    typeof configSettings.slideshow_enabled === 'boolean'
      ? configSettings.slideshow_enabled
      : values.slideshow === 1

  const appliedConfigState = state.configState as
    | { settings?: Record<string, unknown> }
    | undefined
  const appliedInterval = appliedConfigState?.settings
    ? (appliedConfigState.settings['report_interval_seconds'] ??
      appliedConfigState.settings['mqtt_interval'])
    : undefined
  const reportIntervalSeconds =
    typeof (configSettings.report_interval_seconds ?? configSettings.mqtt_interval) === 'number'
      ? Number(configSettings.report_interval_seconds ?? configSettings.mqtt_interval)
      : typeof appliedInterval === 'number'
        ? appliedInterval
        : 30
  const reportIntervalLabel = reportIntervalSeconds >= 60
    ? `${Math.floor(reportIntervalSeconds / 60)} min${reportIntervalSeconds % 60 ? ` ${reportIntervalSeconds % 60} s` : ''}`
    : `${reportIntervalSeconds} s`

  const historyKeys = [
    ...new Set([...deviceMetrics(device).map((metric) => metric.key), ...Object.keys(values)])
  ]

  const updateConfigField = (key: string, value: string | number | boolean): void => {
    setDraft((current) => JSON.stringify({ ...parseSettings(current), [key]: value }, null, 2))
  }

  const saveConfig = async (): Promise<void> => {
    setConfigBusy(true)
    setConfigError(null)
    setNotice(null)
    try {
      const settings: unknown = JSON.parse(draft ?? '{}')
      if (!settings || typeof settings !== 'object' || Array.isArray(settings)) {
        throw new Error(t('device.configMustBeJsonObject'))
      }
      const result = await window.nexus.mqtt.setDeviceConfig({
        deviceId: device.id,
        settings: settings as Record<string, string | number | boolean>
      })
      if (!result.ok) {
        throw new Error(result.error.message)
      }
      setConfig(result.data)
      setDraft(JSON.stringify(result.data.settings, null, 2))
      setNotice(
        t('device.configPublishedWaiting').replace('{revision}', String(result.data.revision))
      )
    } catch (cause) {
      setConfigError(cause instanceof Error ? cause.message : t('device.configInvalid'))
    } finally {
      setConfigBusy(false)
    }
  }

  const sendCommand = async (command: string, args: Record<string, unknown>): Promise<void> => {
    const key = `${command}:${JSON.stringify(args)}`
    setBusyCommand(key)
    setError(null)
    setNotice(null)
    try {
      const result = await window.nexus.mqtt.sendCommand({
        deviceId: device.mqttClientId,
        command,
        args
      })
      if (!result.ok) {
        throw new Error(result.error.message)
      }
      setNotice(
        result.data.ok
          ? t('device.commandAck').replace('{command}', command).replace('{device}', device.name)
          : t('device.commandRejected').replace('{command}', command).replace('{error}', result.data.error ?? t('status.error'))
      )
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('device.commandFailed'))
    } finally {
      setBusyCommand(null)
    }
  }

  return (
    <div className="space-y-6">
      <Link
        to="/devices"
        className="inline-flex items-center gap-1.5 text-xs text-muted transition-colors hover:text-text"
      >
        <ArrowLeft size={14} />
        Tous les appareils
      </Link>

      <PageHeader
        title={device.name}
        description={`${device.mqttClientId} ? ${device.projectName ?? t('device.notLinkedToProject')}`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={DEVICE_STATUS_TONES[device.status]}>
              {t(DEVICE_STATUS_KEYS[device.status])}
            </Badge>
            <Button variant="subtle" onClick={() => setEditOpen(true)}>
              <Pencil size={15} />
              {t('common.edit')}
            </Button>
          </div>
        }
      />

      {error ? (
        <div className="flex items-start justify-between gap-3 rounded-lg border border-danger/30 bg-danger/10 px-4 py-3 text-xs text-danger">
          <span>{error}</span>
          <button
            type="button"
            aria-label={t('common.close')}
            onClick={() => setError(null)}
            className="shrink-0 rounded p-0.5 hover:bg-danger/10"
          >
            <X size={14} />
          </button>
        </div>
      ) : null}

      {notice ? (
        <div className="flex items-start justify-between gap-3 rounded-lg border border-success/30 bg-success/10 px-4 py-3 text-xs break-all text-success">
          <span>{notice}</span>
          <button
            type="button"
            aria-label={t('common.close')}
            onClick={() => setNotice(null)}
            className="shrink-0 rounded p-0.5 hover:bg-success/10"
          >
            <X size={14} />
          </button>
        </div>
      ) : null}

      <Card>
        <CardHeader
          title={t('device.infoTitle')}
          description={t('device.infoDesc')}
        />
        <div className="grid gap-2 px-5 py-4 sm:grid-cols-2 lg:grid-cols-3">
          <InfoRow label={t('device.id')} value={device.mqttClientId} />
          <InfoRow label={t('device.project')} value={device.projectName ?? 'Non associé'} />
          <InfoRow label={t('device.ip')} value={device.ip ?? t('common.unknown')} />
          <InfoRow label={t('device.mac')} value={device.mac ?? t('common.unknown')} />
          <InfoRow
            label={t('device.model')}
            value={device.model ?? (typeof state.model === 'string' ? state.model : t('common.unknown'))}
          />
          <InfoRow
            label={t('device.firmware')}
            value={device.firmware ?? (typeof state.fw === 'string' ? state.fw : t('common.unknown'))}
          />
          <InfoRow label={t('device.rssi')} value={rssi === null ? '—' : `${rssi} dBm`} />
          <InfoRow
            label={t('device.uptime')}
            value={uptime === null ? '—' : formatUptime(uptime)}
          />
          <InfoRow
            label={t('device.lastSeen')}
            value={device.lastSeenAt ? formatRelativeTime(device.lastSeenAt) : t('common.none')}
          />
        </div>
      </Card>

      <Card>
        <CardHeader
          title={t('device.liveTitle')}
          description={t('device.liveDesc')}
        />
        <div className="px-5 py-4">
          {metrics.length === 0 ? (
            <p className="rounded-lg border border-dashed border-border px-3 py-4 text-center text-xs text-muted">
              Aucune mesure reçue pour le moment.
            </p>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {metrics.map((metric) => (
                <div
                  key={metric.key}
                  className="rounded-lg border border-border bg-raised/30 px-3 py-2.5"
                >
                  <p className="text-[11px] text-muted">{metric.label}</p>
                  <p className="mt-1 text-lg font-semibold tabular-nums text-primary">
                    {metric.value === null ? '—' : metric.value.toFixed(metric.precision)}
                    {metric.value !== null && metric.unit ? (
                      <span className="ml-1 text-xs font-medium text-muted">{metric.unit}</span>
                    ) : null}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </Card>

      <DeviceAlerts device={device} metrics={metrics} />

      <Card>
        <CardHeader
          title={t('device.commandsTitle')}
          description={t('device.commandsDesc')}
        />
        <div className="space-y-3 px-5 py-4">
          {commands.length === 0 ? (
            <p className="text-xs text-muted">
              Cet appareil n’annonce encore aucune commande. Les capacités apparaissent après sa
              première publication d’état.
            </p>
          ) : (
            commands.map((command) => {
              if (command.kind === 'boolean') {
                return (
                  <div key={command.key} className="flex flex-wrap items-center gap-2">
                    <span className="min-w-36 text-xs font-medium">{command.label}</span>
                    {[true, false].map((value) => {
                      const key = `${command.key}:${JSON.stringify({ value })}`
                      return (
                        <Button
                          key={String(value)}
                          disabled={busyCommand !== null}
                          onClick={() => void sendCommand(command.key, { value })}
                        >
                          {busyCommand === key
                            ? t('common.sending')
                            : `${command.label} ? ${value ? t('common.enable') : t('common.disable')}`}
                        </Button>
                      )
                    })}
                  </div>
                )
              }

              if (command.kind === 'number') {
                const value = commandValues[command.key] ?? ''
                const key = `${command.key}:${JSON.stringify({ value: Number(value) })}`
                return (
                  <div key={command.key} className="flex flex-wrap items-center gap-2">
                    <span className="min-w-36 text-xs font-medium">
                      {command.label}
                      {command.unit ? <span className="text-muted"> ({command.unit})</span> : null}
                    </span>
                    <input
                      aria-label={`${command.label} pour ${device.name}`}
                      type="number"
                      inputMode="decimal"
                      value={value}
                      onChange={(event) =>
                        setCommandValues((current) => ({
                          ...current,
                          [command.key]: event.target.value
                        }))
                      }
                      className="w-24 rounded-lg border border-border bg-raised px-2 py-2 text-xs text-text outline-none focus:border-accent"
                    />
                    <Button
                      disabled={
                        busyCommand !== null ||
                        value.trim() === '' ||
                        !Number.isFinite(Number(value))
                      }
                      onClick={() => void sendCommand(command.key, { value: Number(value) })}
                    >
                      <Play size={13} />
                      {busyCommand === key ? t('common.sending') : t('common.apply')}
                    </Button>
                  </div>
                )
              }

              const key = `${command.key}:{}`
              return (
                <div key={command.key} className="flex flex-wrap items-center gap-2">
                  <span className="min-w-36 text-xs font-medium">{command.label}</span>
                  <Button
                    disabled={busyCommand !== null}
                    onClick={() => void sendCommand(command.key, {})}
                  >
                    <Play size={13} />
                    {busyCommand === key ? t('common.sending') : t('common.execute')}
                  </Button>
                </div>
              )
            })
          )}
        </div>
      </Card>

      <Card>
        <CardHeader
          title={t('device.configTitle')}
          description={t('device.configDesc')}
          action={
            <Badge tone={config?.inSync ? 'success' : 'neutral'}>
              {config?.inSync
                ? t('projectDetail.revisionApplied').replace('{revision}', String(config.revision))
                : t('projectDetail.revisionDesired').replace('{desired}', String(config?.revision ?? 0)).replace('{applied}', String(config?.appliedRevision ?? '?'))}
            </Badge>
          }
        />
        <div className="space-y-4 px-5 py-4">
          {configError ? (
            <p role="alert" className="text-xs text-danger">
              {configError}
            </p>
          ) : null}

          <div className="rounded-xl border border-accent/30 bg-accent/5 p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-primary">{t('device.reportInterval')}</p>
                <p className="mt-1 text-xs text-muted">{t('device.reportIntervalHint')}</p>
              </div>
              <Badge tone="neutral">{t('device.intervalSelected').replace('{duration}', reportIntervalLabel)}</Badge>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4" role="group" aria-label={t('device.reportInterval')}>
              {[
                { seconds: 5, label: t('device.intervalFast'), detail: t('device.intervalFastDetail') },
                { seconds: 30, label: t('device.intervalBalanced'), detail: t('device.intervalBalancedDetail') },
                { seconds: 60, label: t('device.intervalMinute'), detail: t('device.intervalMinuteDetail') },
                { seconds: 300, label: t('device.intervalFiveMinutes'), detail: t('device.intervalFiveMinutesDetail') }
              ].map((preset) => {
                const selected = reportIntervalSeconds === preset.seconds
                return (
                  <button
                    key={preset.seconds}
                    type="button"
                    disabled={configBusy}
                    aria-pressed={selected}
                    onClick={() => updateConfigField('report_interval_seconds', preset.seconds)}
                    className={`rounded-lg border px-3 py-2.5 text-left transition-colors disabled:opacity-50 ${selected ? 'border-accent bg-accent/15 text-accent' : 'border-border bg-base text-primary hover:border-accent/60'}`}
                  >
                    <span className="block text-sm font-semibold">{preset.label}</span>
                    <span className="mt-0.5 block text-[10px] text-muted">{preset.detail}</span>
                  </button>
                )
              })}
            </div>
            <label htmlFor="device-report-interval" className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted">
              {t('device.intervalCustom')}
              <input
                id="device-report-interval"
                type="number"
                min={5}
                max={3600}
                step={1}
                value={reportIntervalSeconds}
                disabled={configBusy}
                onChange={(event) => {
                  const value = Number(event.target.value)
                  if (Number.isInteger(value) && value >= 5 && value <= 3600) {
                    updateConfigField('report_interval_seconds', value)
                  }
                }}
                className="w-24 rounded-md border border-border bg-base px-2.5 py-2 text-xs text-primary outline-none focus:border-accent"
              />
              {t('common.seconds')}
            </label>
          </div>

          {isPhotoFrame ? (
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="flex flex-col gap-1 text-[11px] text-muted">
                Luminosité (%)
                <input
                  type="number"
                  min={10}
                  max={100}
                  step={1}
                  value={brightness}
                  onChange={(event) =>
                    updateConfigField('brightness_pct', Number(event.target.value))
                  }
                  className="rounded-md border border-border bg-base px-2.5 py-2 text-xs text-primary outline-none focus:border-accent"
                />
              </label>
              <label className="flex flex-col gap-1 text-[11px] text-muted">
                Intervalle du diaporama
                <select
                  value={slideInterval}
                  onChange={(event) =>
                    updateConfigField('slide_interval_seconds', Number(event.target.value))
                  }
                  className="rounded-md border border-border bg-base px-2.5 py-2 text-xs text-primary outline-none focus:border-accent"
                >
                  {SLIDE_INTERVALS.map((seconds) => (
                    <option key={seconds} value={seconds}>
                      {seconds} s
                    </option>
                  ))}
                </select>
              </label>
              <div className="rounded-md border border-border bg-base px-2.5">
                <Toggle
                  label={t('device.slideshow')}
                  checked={slideshow}
                  onChange={(next) => updateConfigField('slideshow_enabled', next)}
                />
              </div>
            </div>
          ) : null}

          <details className="rounded-lg border border-border bg-raised/20 px-3 py-2">
            <summary className="cursor-pointer text-[11px] font-medium text-muted">
              {t('device.config')} JSON avancée
            </summary>
            <textarea
              aria-label={`{t('device.config')} MQTT de ${device.name}`}
              className="mt-2 min-h-28 w-full rounded-md border border-border bg-base px-3 py-2 font-mono text-xs text-primary outline-none focus:border-accent"
              spellCheck={false}
              value={draft ?? '{}'}
              onChange={(event) => setDraft(event.target.value)}
            />
          </details>

          <div className="flex justify-end">
            <Button variant="primary" disabled={configBusy} onClick={() => void saveConfig()}>
              <Settings2 size={14} />
              {configBusy ? t('common.publishing') : t('device.publishConfig')}
            </Button>
          </div>
        </div>
      </Card>

      {isPhotoFrame ? (
        <Card>
          <CardHeader
            title={t('device.filesTitle')}
            description={t('device.filesDesc')}
          />
          <div className="px-5 py-4">
            <DevicePhotoManager key={device.id} device={device} />
          </div>
        </Card>
      ) : null}

      <Card>
        <CardHeader
          title={t('device.historyTitle')}
          description={t('device.historyDesc')}
          action={
            <div className="flex items-center gap-2">
              <select
                aria-label={t('device.historyRange')}
                value={historyRange}
                onChange={(event) => setHistoryRange(Number(event.target.value) as 6 | 24 | 168)}
                className="rounded-lg border border-border bg-bg px-2.5 py-1.5 text-xs text-primary outline-none focus:border-accent"
              >
                <option value={6}>{t('history.6h')}</option>
                <option value={24}>{t('history.24h')}</option>
                <option value={168}>{t('history.7d')}</option>
              </select>
              <Button
                variant="subtle"
                onClick={() =>
                  void window.nexus.history.exportCsv(device.id).then((result) => {
                    if (!result.ok) setError(errorMessage(result.error))
                  })
                }
              >
                <Download size={14} /> CSV complet
              </Button>
            </div>
          }
        />
        <div className="px-5 py-4">
          {historyKeys.length === 0 ? (
            <p className="text-xs text-muted">{t('device.noMetrics')}</p>
          ) : (
            <div className="grid gap-3 lg:grid-cols-2">
              {historyKeys.map((key) => {
                const definition = deviceMetrics(device).find((metric) => metric.key === key)
                return (
                  <TelemetryChart
                    key={key}
                    points={history}
                    metricKey={key}
                    label={metricLabel(key, definition)}
                    unit={metricUnit(key, definition)}
                    precision={metricPrecision(key, definition)}
                  />
                )
              })}
            </div>
          )}
        </div>
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-danger/30 bg-danger/5 px-5 py-4">
        <div>
          <p className="text-sm font-medium">{t('common.delete')} cet appareil</p>
          <p className="mt-0.5 text-xs text-muted">
            L’appareil sera retiré de NEXUS. Le matériel et sa carte SD ne sont pas modifiés.
          </p>
        </div>
        <Button
          variant="ghost"
          className="text-danger hover:bg-danger/10 hover:text-danger"
          onClick={() => setDeleting(true)}
        >
          <Trash2 size={15} />
          {t('common.delete')} l’appareil
        </Button>
      </div>

      <p className="text-[11px] text-muted">
        {t('device.registeredAt')} {formatDateTime(device.createdAt)} ? {t('device.updatedAt')}{' '}
        {formatDateTime(device.updatedAt)}
      </p>

      <DeviceFormModal
        open={editOpen}
        device={device}
        onSaved={() => void loadDevices(true)}
        onClose={() => setEditOpen(false)}
      />

      <ConfirmDialog
        open={deleting}
        title={t('device.deleteTitle')}
        description={t('device.deleteDescription').replace('{name}', device.name).replace('{id}', device.mqttClientId)}
        onClose={() => setDeleting(false)}
        onConfirm={async () => {
          await removeDevice(device.id)
          navigate('/devices')
        }}
      />
    </div>
  )
}
