import { useMemo, useState, type ReactNode } from 'react'
import {useLinks} from '../hooks/use-links'
import { useI18n } from '../hooks/use-i18n'
import { Check, Eye, Palette, SlidersHorizontal, X } from 'lucide-react'
import {
  dashboardWidgetConfigSchema,
  validateWidgetConfig,
  type DashboardWidgetConfig,
  type DashboardWidgetType
} from '@shared/schemas/dashboard'
import type { DeviceRecord } from '@shared/types/project'
import type { DiagnosticsInfo } from '@shared/types/ipc'
import { useSettingsStore } from '../store/settings-store'
import { Button, Card, Toggle } from './ui'
import { Modal } from './modal'
import { WIDGET_LIST, WIDGET_REGISTRY, seedWidgetConfig } from './widget-registry'
import { deviceCommands } from '../lib/telemetry'
import { INTERNAL_VALUE_OPTIONS, widgetMetricOptions } from '../lib/widget-data'

const inputClass =
  'rounded-md border border-border bg-base px-2.5 py-2 text-xs text-primary outline-none focus:border-accent'

const accentOptionDefs: Array<{ value: NonNullable<DashboardWidgetConfig['accent']>; labelKey: string; color: string }> = [
  { value: 'cyan', labelKey: 'color.cyan', color: '#22D3EE' },
  { value: 'blue', labelKey: 'color.blue', color: '#1D7FD6' },
  { value: 'teal', labelKey: 'color.teal', color: '#0D9488' },
  { value: 'success', labelKey: 'color.green', color: '#15803D' },
  { value: 'warning', labelKey: 'color.orange', color: '#B45309' },
  { value: 'danger', labelKey: 'color.red', color: '#B91C1C' }
]

function Field({
  label,
  hint,
  children
}: {
  label: string
  hint?: string
  children: ReactNode
}): React.JSX.Element {
  return (
    <label className="flex flex-col gap-1 text-[11px] text-muted">
      <span>{label}</span>
      {children}
      {hint ? <span className="text-[10px] text-muted/80">{hint}</span> : null}
    </label>
  )
}

export interface WidgetEditorProps {
  mode: 'add' | 'edit'
  initialType: DashboardWidgetType
  initialConfig?: DashboardWidgetConfig
  devices: DeviceRecord[]
  diagnostics: DiagnosticsInfo | null
  onClose: () => void
  onSubmit: (type: DashboardWidgetType, config: DashboardWidgetConfig) => void
}

export function WidgetEditor({
  mode,
  initialType,
  initialConfig,
  devices,
  diagnostics,
  onClose,
  onSubmit
}: WidgetEditorProps): React.JSX.Element {
  const { t } = useI18n()
  const links=useLinks()
  const settings = useSettingsStore((state) => state.settings)
  const wledStrips = settings?.wledStrips ?? []
  const wledGroups = settings?.wledGroups ?? []
  const [type, setType] = useState<DashboardWidgetType>(initialType)
  const [config, setConfig] = useState<DashboardWidgetConfig>(() =>
    mode === 'edit' && initialConfig
      ? { ...initialConfig }
      : seedWidgetConfig(initialType, devices, wledStrips, wledGroups)
  )
  const [error, setError] = useState<string | null>(null)

  const definition = WIDGET_REGISTRY[type]
  const supportsInternal = type === 'metric' || type === 'gauge' || type === 'indicator'
  const device = devices.find((entry) => entry.id === config.deviceId)
  const metricOptions = widgetMetricOptions(device)
  const commandOptions = device ? deviceCommands(device) : []
  const commandDefinition = commandOptions.find((command) => command.key === config.command)

  const setField = (key: keyof DashboardWidgetConfig, value: unknown): void => {
    setConfig((previous) => {
      const next: DashboardWidgetConfig = { ...previous }
      if (value === undefined || value === null || value === '') {
        delete (next as Record<string, unknown>)[key]
      } else {
        ;(next as Record<string, unknown>)[key] = value
      }
      return next
    })
    setError(null)
  }

  const changeType = (nextType: DashboardWidgetType): void => {
    setType(nextType)
    setConfig(seedWidgetConfig(nextType, devices, wledStrips, wledGroups))
    setError(null)
  }

  const changeDevice = (deviceId: string): void => {
    const nextDevice = devices.find((entry) => entry.id === deviceId)
    setConfig((previous) => {
      const next: DashboardWidgetConfig = { ...previous }
      if (deviceId) next.deviceId = deviceId
      else delete next.deviceId
      if (definition.dataSource === 'device-metric' || definition.dataSource === 'device-table') {
        const metric = nextDevice ? widgetMetricOptions(nextDevice)[0]?.key : undefined
        if (metric) next.metricKey = metric
      }
      if (definition.dataSource === 'device-command') {
        const command = nextDevice ? deviceCommands(nextDevice)[0]?.key : undefined
        if (command) next.command = command
        else delete next.command
      }
      return next
    })
    setError(null)
  }

  const validation = useMemo(() => {
    const parsed = dashboardWidgetConfigSchema.safeParse(config)
    if (!parsed.success) {
      return {
        config: null,
        errors: parsed.error.issues.map((issue) => issue.message)
      }
    }
    return { config: parsed.data, errors: validateWidgetConfig(type, parsed.data) }
  }, [config, type])

  const submit = (): void => {
    if (!validation.config || validation.errors.length > 0) {
      setError(validation.errors[0] ?? t('widgetEditor.invalidWidget'))
      return
    }
    onSubmit(type, validation.config)
  }

  const Preview = definition.Component
  const previewConfig = validation.config ?? config

  return (
    <Modal
      open
      onClose={onClose}
      title={mode === 'add' ? t('widgetEditor.addTitle') : t('widgetEditor.editTitle')}
      description={t('widgetEditor.desc')}
      size="lg"
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
          <Button
            type="button"
            variant="primary"
            onClick={submit}
            disabled={validation.errors.length > 0}
          >
            <Check size={14} />
            {mode === 'add' ? t('widgetEditor.addToDashboard') : t('common.save')}
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        {mode === 'add' ? (
          <section className="space-y-2">
            <p className="text-[11px] font-medium tracking-wide text-muted uppercase">{t("widgetEditor.type")}</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {WIDGET_LIST.map((entry) => {
                const Icon = entry.icon
                const active = entry.type === type
                return (
                  <button
                    key={entry.type}
                    type="button"
                    aria-pressed={active}
                    onClick={() => changeType(entry.type)}
                    className={`flex items-start gap-2.5 rounded-lg border p-2.5 text-left transition-colors ${
                      active
                        ? 'border-accent bg-accent-soft/30'
                        : 'border-border bg-raised/30 hover:border-accent/40'
                    }`}
                  >
                    <Icon size={16} className={active ? 'mt-0.5 text-accent' : 'mt-0.5 text-muted'} />
                    <span className="min-w-0">
                      <span className="block text-xs font-medium text-text">{entry.labelKey ? t(entry.labelKey) : entry.label}</span>
                      <span className="mt-0.5 block text-[10px] leading-snug text-muted">
                        {entry.descriptionKey ? t(entry.descriptionKey) : entry.description}
                      </span>
                    </span>
                  </button>
                )
              })}
            </div>
          </section>
        ) : (
          <Field label={t('widgetEditor.type')} hint={t('widgetEditor.typeHint')}>
            <select
              className={inputClass}
              value={type}
              onChange={(event) => changeType(event.target.value as DashboardWidgetType)}
            >
              {WIDGET_LIST.map((entry) => (
                <option key={entry.type} value={entry.type}>
                  {entry.labelKey ? t(entry.labelKey) : entry.label}
                </option>
              ))}
            </select>
          </Field>
        )}

        <section className="grid gap-6 lg:grid-cols-[1.15fr_0.85fr]">
          <div className="space-y-5">
            <div className="space-y-3">
              <p className="flex items-center gap-1.5 text-[11px] font-medium tracking-wide text-muted uppercase">
                <SlidersHorizontal size={12} /> {t('widgetEditor.dataSource')}</p>

              {definition.dataSource === 'device-metric' ? (
                <>
                  {supportsInternal ? (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        aria-pressed={(config.source ?? 'device') === 'device'}
                        onClick={() => setField('source', 'device')}
                        className={`rounded-md border px-2.5 py-1.5 text-[11px] ${
                          (config.source ?? 'device') === 'device'
                            ? 'border-accent bg-accent-soft text-accent'
                            : 'border-border text-muted'
                        }`}
                      >
                        {t('widgetEditor.deviceMetric')}
                      </button>
                      <button
                        type="button"
                        aria-pressed={config.source === 'internal'}
                        onClick={() => setField('source', 'internal')}
                        className={`rounded-md border px-2.5 py-1.5 text-[11px] ${
                          config.source === 'internal'
                            ? 'border-accent bg-accent-soft text-accent'
                            : 'border-border text-muted'
                        }`}
                      >
                        {t('widgetEditor.internalValue')}
                      </button>
                    </div>
                  ) : null}

                  {supportsInternal && config.source === 'internal' ? (
                    <Field label={t('widgetEditor.internalKey')}>
                      <select
                        className={inputClass}
                        value={config.internalKey ?? ''}
                        onChange={(event) => setField('internalKey', event.target.value)}
                      >
                        <option value="">{t('widgetEditor.select')}</option>
                        {INTERNAL_VALUE_OPTIONS.map((option) => (
                          <option key={option.key} value={option.key}>
                            {option.labelKey ? t(option.labelKey) : option.label}
                          </option>
                        ))}
                      </select>
                    </Field>
                  ) : (
                    <>
                      <Field label={t('common.device')}>
                        <select
                          className={inputClass}
                          value={config.deviceId ?? ''}
                          onChange={(event) => changeDevice(event.target.value)}
                        >
                          <option value="">{t('widgetEditor.select')}</option>
                          {devices.map((entry) => (
                            <option key={entry.id} value={entry.id}>
                              {entry.name}
                            </option>
                          ))}
                        </select>
                      </Field>
                      <Field label={t('alerts.metric')}>
                        <select
                          className={inputClass}
                          value={config.metricKey ?? ''}
                          onChange={(event) => setField('metricKey', event.target.value)}
                        >
                          <option value="">{t('widgetEditor.select')}</option>
                          {metricOptions.map((option) => (
                            <option key={option.key} value={option.key}>
                              {option.labelKey ? t(option.labelKey) : option.label}
                              {option.unit ? ` (${option.unit})` : ''}
                            </option>
                          ))}
                        </select>
                      </Field>
                    </>
                  )}
                </>
              ) : null}

              {definition.dataSource === 'device-table' ? (
                <>
                  <Field label={t('common.device')}>
                    <select
                      className={inputClass}
                      value={config.deviceId ?? ''}
                      onChange={(event) => changeDevice(event.target.value)}
                    >
                      <option value="">{t('widgetEditor.select')}</option>
                      {devices.map((entry) => (
                        <option key={entry.id} value={entry.id}>
                          {entry.name}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <div className="space-y-1.5">
                    <p className="text-[11px] text-muted">
                      {t('widgetEditor.metricsHint')}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {metricOptions.map((option) => {
                        const selected = config.metrics?.includes(option.key) ?? false
                        return (
                          <button
                            key={option.key}
                            type="button"
                            aria-pressed={selected}
                            onClick={() => {
                              const current = config.metrics ?? []
                              const next = selected
                                ? current.filter((key) => key !== option.key)
                                : [...current, option.key]
                              setField('metrics', next.length > 0 ? next : undefined)
                            }}
                            className={`rounded-md border px-2 py-1 text-[11px] ${
                              selected
                                ? 'border-accent bg-accent-soft text-accent'
                                : 'border-border text-muted hover:text-text'
                            }`}
                          >
                            {option.labelKey ? t(option.labelKey) : option.label}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                </>
              ) : null}

              {definition.dataSource === 'device-command' ? (
                <>
                  <Field label={t('common.device')}>
                    <select
                      className={inputClass}
                      value={config.deviceId ?? ''}
                      onChange={(event) => changeDevice(event.target.value)}
                    >
                      <option value="">{t('widgetEditor.select')}</option>
                      {devices.map((entry) => (
                        <option key={entry.id} value={entry.id}>
                          {entry.name}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field
                    label={t('widgetEditor.command')}
                    hint={
                      device && commandOptions.length === 0
                        ? t('widgetEditor.noCommands')
                        : t('widgetEditor.commandsFromCapabilities')
                    }
                  >
                    <select
                      className={inputClass}
                      value={config.command ?? ''}
                      onChange={(event) => setField('command', event.target.value)}
                    >
                      <option value="">{t('widgetEditor.select')}</option>
                      {commandOptions.map((command) => (
                        <option key={command.key} value={command.key}>
                          {command.label}
                        </option>
                      ))}
                    </select>
                  </Field>
                  {commandDefinition?.kind === 'boolean' ? (
                    <Field label={t('widgetEditor.sentValue')}>
                      <select
                        className={inputClass}
                        value={String(config.commandValue ?? false)}
                        onChange={(event) => setField('commandValue', event.target.value === 'true')}
                      >
                        <option value="true">{t("widgetEditor.valueTrue")}</option>
                        <option value="false">{t('widgetEditor.valueFalse')}</option>
                      </select>
                    </Field>
                  ) : null}
                  {commandDefinition?.kind === 'number' ? (
                    <Field label={`${t('widgetEditor.sentValue')}${commandDefinition.unit ? ` (${commandDefinition.unit})` : ''}`}>
                      <input
                        type="number"
                        className={inputClass}
                        value={typeof config.commandValue === 'number' ? config.commandValue : 0}
                        onChange={(event) => setField('commandValue', Number(event.target.value))}
                      />
                    </Field>
                  ) : null}
                  <Toggle
                    label={t('widgetEditor.confirm')}
                    description={t('widgetEditor.confirmDesc')}
                    checked={config.confirm !== false}
                    onChange={(checked) => setField('confirm', checked)}
                  />
                </>
              ) : null}

              {definition.dataSource==='govee' && <Field label="Bandeau Govee"><select className={inputClass} value={config.goveeId??''} onChange={e=>setField('goveeId',e.target.value)}><option value="">Choisir un bandeau mémorisé</option>{links.filter(l=>l.saved).map(l=><option key={l.id} value={l.id}>{l.model} · {l.id}</option>)}</select></Field>}
              {definition.dataSource === 'usb' && (
                <Field label="Mesure USB">
                  <select className={inputClass} value={config.usbDeviceId ? config.usbDeviceId + ':' + config.usbMetricId : ''}
                    onChange={(event) => {
                      const [usbDeviceId, usbMetricId] = event.target.value.split(':')
                      setField('usbDeviceId', usbDeviceId || undefined)
                      setField('usbMetricId', usbMetricId || undefined)
                    }}>
                    <option value="">Choisir une mesure</option>
                    {config.usbDeviceId && config.usbMetricId &&
                      !links.some((link) => link.manifest?.id === config.usbDeviceId &&
                        link.manifest?.metrics.some((metric) => metric.id === config.usbMetricId)) &&
                      <option value={config.usbDeviceId + ':' + config.usbMetricId}>
                        {config.usbDeviceId} · {config.usbMetricId} (indisponible)
                      </option>}
                    {links.flatMap(({ manifest }) => manifest ? manifest.metrics.map((metric) => (
                      <option key={manifest.id + ':' + metric.id} value={manifest.id + ':' + metric.id}>
                        {manifest.name} · {metric.label}{manifest.widgets.some((widget) => widget.metric === metric.id) ? ' ★' : ''}
                      </option>
                    )) : [])}
                  </select>
                </Field>
              )}
              {definition.dataSource === 'wled' ? (
                <Field label={t('widgetEditor.wledTarget')}>
                  <select
                    className={inputClass}
                    value={config.wledTargetType && config.wledTargetId
                      ? `${config.wledTargetType}:${config.wledTargetId}`
                      : ''}
                    onChange={(event) => {
                      const [targetType, ...targetIdParts] = event.target.value.split(':')
                      const targetId = targetIdParts.join(':')
                      setConfig((previous) => {
                        const next = { ...previous }
                        if ((targetType === 'strip' || targetType === 'group') && targetId) {
                          next.wledTargetType = targetType
                          next.wledTargetId = targetId
                        } else {
                          delete next.wledTargetType
                          delete next.wledTargetId
                        }
                        return next
                      })
                    }}
                  >
                    <option value="">{t('widgetEditor.select')}</option>
                    {wledStrips.map((strip) => (
                      <option key={`strip:${strip.id}`} value={`strip:${strip.id}`}>
                        {t('widgetEditor.stripPrefix')} ? {strip.name}
                      </option>
                    ))}
                    {wledGroups.map((group) => (
                      <option key={`group:${group.id}`} value={`group:${group.id}`}>
                        {t('widgetEditor.groupPrefix')} ? {group.name}
                      </option>
                    ))}
                  </select>
                  {wledStrips.length === 0 ? (
                    <span className="text-[10px] text-warning">{t('widgetEditor.noWled')}</span>
                  ) : null}
                </Field>
              ) : null}

              {definition.dataSource === 'image' ? (
                <>
                  <Field
                    label={t('widgetEditor.imageUrl')}
                    hint={t('widgetEditor.imageUrlHint')}
                  >
                    <input
                      type="url"
                      className={inputClass}
                      value={config.imageUrl ?? ''}
                      maxLength={500}
                      placeholder="https://exemple.fr/photo.jpg"
                      onChange={(event) => setField('imageUrl', event.target.value)}
                    />
                  </Field>
                  <Field label={t('widgetEditor.caption')}>
                    <input
                      type="text"
                      className={inputClass}
                      value={config.caption ?? ''}
                      maxLength={120}
                      placeholder={t('widgetEditor.captionPh')}
                      onChange={(event) => setField('caption', event.target.value)}
                    />
                  </Field>
                </>
              ) : null}

              {definition.dataSource === 'none' ? (
                <p className="text-xs text-muted">
                  {t('widgetEditor.noConfigNeeded')}
                </p>
              ) : null}
            </div>

            <div className="space-y-3 border-t border-border pt-4">
              <p className="flex items-center gap-1.5 text-[11px] font-medium tracking-wide text-muted uppercase">
                <Eye size={12} /> {t('widgetEditor.display')}
              </p>
              <Field label={t('widgetEditor.customTitle')}>
                <input
                  type="text"
                  className={inputClass}
                  value={config.title ?? ''}
                  maxLength={80}
                  placeholder={t('widgetEditor.customTitlePh')}
                  onChange={(event) => setField('title', event.target.value)}
                />
              </Field>
              {['metric', 'gauge', 'indicator', 'telemetry-chart'].includes(type) ? (
                <div className="grid grid-cols-2 gap-3">
                  <Field label={t('widgetEditor.decimals')}>
                    <input
                      type="number"
                      min={0}
                      max={4}
                      className={inputClass}
                      value={config.precision ?? ''}
                      placeholder={
                        type === 'telemetry-chart' && config.metricKey
                          ? String(metricOptions.find((option) => option.key === config.metricKey)?.precision ?? '')
                          : 'auto'
                      }
                      onChange={(event) =>
                        setField(
                          'precision',
                          event.target.value === '' ? undefined : Number(event.target.value)
                        )
                      }
                    />
                  </Field>
                  <Field label={t('widgetEditor.unit')}>
                    <input
                      type="text"
                      className={inputClass}
                      value={config.unit ?? ''}
                      maxLength={12}
                      placeholder={
                        metricOptions.find((option) => option.key === config.metricKey)?.unit || 'auto'
                      }
                      onChange={(event) => setField('unit', event.target.value)}
                    />
                  </Field>
                </div>
              ) : null}
              {type !== 'image' ? (
                <Field label={t('widgetEditor.density')}>
                  <select
                    className={inputClass}
                    value={config.variant ?? 'default'}
                    onChange={(event) =>
                      setField('variant', event.target.value === 'compact' ? 'compact' : undefined)
                    }
                  >
                    <option value="default">{t("widgetEditor.densityNormal")}</option>
                    <option value="compact">{t("widgetEditor.densityCompact")}</option>
                  </select>
                </Field>
              ) : null}
            </div>

            {type !== 'image' ? (
              <div className="space-y-3 border-t border-border pt-4">
                <p className="flex items-center gap-1.5 text-[11px] font-medium tracking-wide text-muted uppercase">
                  <Palette size={12} /> {t('widgetEditor.styleThresholds')}
                </p>
                <div className="flex flex-wrap gap-2">
                  {accentOptionDefs.map((accent) => {
                    const active = (config.accent ?? 'cyan') === accent.value
                    return (
                      <button
                        key={accent.value}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setField('accent', accent.value)}
                        className={`flex items-center gap-1.5 rounded-lg border px-2 py-1.5 text-[11px] ${
                          active
                            ? 'border-accent bg-accent-soft font-semibold text-accent'
                            : 'border-border text-muted hover:text-text'
                        }`}
                      >
                        <span
                          className="size-3 rounded-full"
                          style={{ backgroundColor: accent.color }}
                        />
                        {t(accent.labelKey)}
                      </button>
                    )
                  })}
                </div>

                {['metric', 'gauge', 'indicator'].includes(type) ? (
                  <div className="grid grid-cols-2 gap-3">
                    <Field label={t('widgetEditor.thresholdDir')}>
                      <select
                        className={inputClass}
                        value={config.direction ?? 'above'}
                        onChange={(event) =>
                          setField(
                            'direction',
                            event.target.value === 'below' ? 'below' : undefined
                          )
                        }
                      >
                        <option value="above">{t("widgetEditor.alertAbove")}</option>
                        <option value="below">{t("widgetEditor.alertBelow")}</option>
                      </select>
                    </Field>
                    <div />
                    <Field label={t('widgetEditor.warnThreshold')}>
                      <input
                        type="number"
                        className={inputClass}
                        value={config.warning ?? ''}
                        placeholder={t('common.none')}
                        onChange={(event) =>
                          setField(
                            'warning',
                            event.target.value === '' ? undefined : Number(event.target.value)
                          )
                        }
                      />
                    </Field>
                    <Field label={t('widgetEditor.dangerThreshold')}>
                      <input
                        type="number"
                        className={inputClass}
                        value={config.danger ?? ''}
                        placeholder={t('common.none')}
                        onChange={(event) =>
                          setField(
                            'danger',
                            event.target.value === '' ? undefined : Number(event.target.value)
                          )
                        }
                      />
                    </Field>
                  </div>
                ) : null}

                {type === 'gauge' ? (
                  <div className="grid grid-cols-2 gap-3">
                    <Field label={t('chart.min')}>
                      <input
                        type="number"
                        className={inputClass}
                        value={config.min ?? ''}
                        onChange={(event) =>
                          setField(
                            'min',
                            event.target.value === '' ? undefined : Number(event.target.value)
                          )
                        }
                      />
                    </Field>
                    <Field label={t('chart.max')}>
                      <input
                        type="number"
                        className={inputClass}
                        value={config.max ?? ''}
                        onChange={(event) =>
                          setField(
                            'max',
                            event.target.value === '' ? undefined : Number(event.target.value)
                          )
                        }
                      />
                    </Field>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>

          <div className="space-y-2">
            <p className="text-[11px] font-medium tracking-wide text-muted uppercase">{t('widgetEditor.livePreview')}</p>
            <Card className="h-52 overflow-hidden p-2">
              <div className="h-full">
                <Preview config={previewConfig} devices={devices} diagnostics={diagnostics} />
              </div>
            </Card>
            <p className="text-[10px] leading-relaxed text-muted">
              L’aperçu utilise exactement le composant du registre. Aucun script utilisateur n’est
              exécuté et l’image reste limitée aux URL http(s).
            </p>
          </div>
        </section>

        {validation.errors.length > 0 ? (
          <div className="rounded-lg border border-warning/30 bg-warning/10 px-3 py-2 text-xs text-warning">
            <p className="font-medium">{t('widgetEditor.invalid')}</p>
            <ul className="mt-1 list-inside list-disc">
              {validation.errors.map((message) => (
                <li key={message}>{message}</li>
              ))}
            </ul>
          </div>
        ) : null}

        {error ? (
          <div className="flex items-start justify-between gap-2 rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger">
            <span>{error}</span>
            <button type="button" aria-label={t('common.close')} onClick={() => setError(null)}>
              <X size={13} />
            </button>
          </div>
        ) : null}
      </div>
    </Modal>
  )
}
