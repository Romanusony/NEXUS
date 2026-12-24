import { useCallback, useEffect, useMemo, useState } from 'react'
import { useI18n } from '../hooks/use-i18n'
import { Bell, BellOff, Plus, Trash2 } from 'lucide-react'
import type {
  AlertEvent,
  AlertNotificationRecord,
  AlertOperator,
  AlertRule,
  RuleExecutionRecord
} from '@shared/types/alert'
import type { DeviceRecord } from '@shared/types/project'
import type { DeviceMetricValue } from '../lib/telemetry'
import { Badge, Button, Card, CardHeader } from './ui'
import { errorMessage, unwrap } from '../lib/api'
import { formatDateTime } from '../lib/format'

const OPERATOR_LABELS: Record<AlertOperator, string> = {
  gt: '> supérieur à',
  gte: '≥ supérieur ou égal',
  lt: '< inférieur à',
  lte: '≤ inférieur ou égal'
}

function metricLabel(metrics: DeviceMetricValue[], key: string): string {
  if (key === 'device_status') return 'État de connexion (1=en ligne, 0=hors ligne)'
  return metrics.find((metric) => metric.key === key)?.label ?? key.replaceAll('_', ' ')
}

function metricUnit(metrics: DeviceMetricValue[], key: string): string {
  return metrics.find((metric) => metric.key === key)?.unit ?? ''
}

function metricPrecision(metrics: DeviceMetricValue[], key: string): number {
  return metrics.find((metric) => metric.key === key)?.precision ?? 0
}

export function DeviceAlerts({
  device,
  metrics
}: {
  device: DeviceRecord
  metrics: DeviceMetricValue[]
}): React.JSX.Element {
  const { t } = useI18n()
  const [rules, setRules] = useState<AlertRule[]>([])
  const [events, setEvents] = useState<AlertEvent[]>([])
  const [notifications, setNotifications] = useState<AlertNotificationRecord[]>([])
  const [executions, setExecutions] = useState<RuleExecutionRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [metricKey, setMetricKey] = useState(metrics[0]?.key ?? 'temperature')
  const [operator, setOperator] = useState<AlertOperator>('gt')
  const [editing, modify] = useState<AlertRule | null>(null)
  const [threshold, setThreshold] = useState('')
  const [hysteresis, setHysteresis] = useState('0')
  const [cooldownSeconds, setCooldownSeconds] = useState('0')
  const [actionKind, setActionKind] = useState<'notify' | 'command' | 'widget'>('notify')
  const [commandKey, setCommandKey] = useState('')
  const [commandValue, setCommandValue] = useState('')
  const [widgetTargets, setWidgetTargets] = useState<
    Array<{ dashboardId: string; dashboardName: string; widgetId: string; title: string }>
  >([])
  const [widgetChoice, setWidgetChoice] = useState('')

  const metricKeys = useMemo(() => {
    return Array.from(
      new Set([
        ...metrics.map((m) => m.key),
        ...rules.map((r) => r.metricKey),
        'temperature',
        'humidity',
        'pressure',
        'voltage',
        'current',
        'device_status'
      ])
    )
  }, [metrics, rules])

  useEffect(() => {
    void window.nexus.dashboards.list().then((result) => {
      if (!result.ok) return
      setWidgetTargets(
        result.data.flatMap((dashboard) =>
          dashboard.layout.map((widget) => ({
            dashboardId: dashboard.id,
            dashboardName: dashboard.name,
            widgetId: widget.i,
            title: widget.config.title ?? widget.type
          }))
        )
      )
    })
  }, [])

  const effectiveMetricKey = metricKeys.includes(metricKey)
    ? metricKey
    : (metricKeys[0] ?? 'temperature')

  const load = useCallback(async (): Promise<void> => {
    try {
      const [nextRules, nextEvents, nextNotifications, nextExecutions] = await Promise.all([
        unwrap(window.nexus.alerts.listRules(device.id)),
        unwrap(window.nexus.alerts.listEvents({ deviceId: device.id, limit: 20 })),
        unwrap(window.nexus.alerts.listNotifications(device.id)),
        unwrap(window.nexus.alerts.listExecutions(device.id))
      ])
      setRules(nextRules)
      setEvents(nextEvents)
      setNotifications(nextNotifications)
      setExecutions(nextExecutions)
      setError(null)
    } catch (cause) {
      setError(errorMessage(cause))
    } finally {
      setLoading(false)
    }
  }, [device.id])

  useEffect(() => {
    let active = true
    const refresh = (): void => {
      void Promise.all([
        window.nexus.alerts.listRules(device.id),
        window.nexus.alerts.listEvents({ deviceId: device.id, limit: 20 }),
        window.nexus.alerts.listNotifications(device.id),
        window.nexus.alerts.listExecutions(device.id)
      ])
        .then(([rulesResult, eventsResult, notificationsResult, executionsResult]) => {
          if (!active) return
          if (!rulesResult.ok) {
            setError(rulesResult.error.message)
          } else if (!eventsResult.ok) {
            setError(eventsResult.error.message)
          } else if (!notificationsResult.ok) {
            setError(notificationsResult.error.message)
          } else if (!executionsResult.ok) {
            setError(executionsResult.error.message)
          } else {
            setRules(rulesResult.data)
            setEvents(eventsResult.data)
            setNotifications(notificationsResult.data)
            setExecutions(executionsResult.data)
            setError(null)
          }
          setLoading(false)
        })
        .catch((cause: unknown) => {
          if (!active) return
          setError(errorMessage(cause))
          setLoading(false)
        })
    }

    refresh()
    const unsubscribe = window.nexus.alerts.onEvent((notification) => {
      if (notification.event.deviceId === device.id) refresh()
    })
    return () => {
      active = false
      unsubscribe()
    }
  }, [device.id])

  const activeCount = events.filter((event) => event.resolvedAt === null).length

  const addRule = async (): Promise<void> => {
    const value = Number(threshold.replace(',', '.'))
    if (!Number.isFinite(value)) {
      setError(t('alerts.invalidThreshold'))
      return
    }
    setBusy(true)
    setError(null)
    try {
      const patch: import('@shared/schemas/alert').AlertRuleUpdateInput = {
        metricKey: effectiveMetricKey,
        operator,
        threshold: value,
        hysteresis: Math.max(0, Number(hysteresis.replace(',', '.')) || 0),
        cooldownSeconds: Math.max(0, Number(cooldownSeconds) || 0),
        action:
          actionKind === 'notify'
            ? { kind: 'notify' }
            : actionKind === 'command'
              ? {
                  kind: 'command',
                  command: commandKey,
                  args:
                    commandValue === ''
                      ? {}
                      : {
                          value: Number.isFinite(Number(commandValue))
                            ? Number(commandValue)
                            : commandValue
                        }
                }
              : {
                  kind: 'widget',
                  dashboardId: widgetChoice.split('|')[0] ?? '',
                  widgetId: widgetChoice.split('|')[1] ?? ''
                }
      }
      if (editing) await unwrap(window.nexus.alerts.updateRule(editing.id, patch))
      else
        await unwrap(
          window.nexus.alerts.createRule({
            deviceId: device.id,
            metricKey: effectiveMetricKey,
            operator,
            threshold: value,
            ...patch
          })
        )
      modify(null)
      setThreshold('')
      await load()
    } catch (cause) {
      setError(errorMessage(cause))
    } finally {
      setBusy(false)
    }
  }

  const toggleRule = async (rule: AlertRule): Promise<void> => {
    setBusy(true)
    setError(null)
    try {
      await unwrap(window.nexus.alerts.updateRule(rule.id, { enabled: !rule.enabled }))
      await load()
    } catch (cause) {
      setError(errorMessage(cause))
    } finally {
      setBusy(false)
    }
  }

  const deleteRule = async (rule: AlertRule): Promise<void> => {
    setBusy(true)
    setError(null)
    try {
      await unwrap(window.nexus.alerts.removeRule(rule.id))
      if (editing?.id === rule.id) modify(null)
      await load()
    } catch (cause) {
      setError(errorMessage(cause))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card>
      <CardHeader
        title={t('alerts.title')}
        description={t('alerts.desc')}
        action={
          <Badge tone={activeCount > 0 ? 'danger' : 'neutral'}>
            {activeCount > 0
              ? `${activeCount} ${t('alerts.active').toLowerCase()}`
              : t('alerts.noneActive')}
          </Badge>
        }
      />
      <div className="space-y-4 px-5 py-4">
        {error ? (
          <p role="alert" className="text-xs text-danger">
            {error}
          </p>
        ) : null}

        {loading ? (
          <p className="text-xs text-muted">{t('common.loading')}…</p>
        ) : rules.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border px-3 py-4 text-center text-xs text-muted">
            {t('alerts.none')}
          </p>
        ) : (
          <ul className="divide-y divide-border rounded-lg border border-border">
            {rules.map((rule) => (
              <li key={rule.id} className="flex flex-wrap items-center gap-3 px-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-medium">
                    {metricLabel(metrics, rule.metricKey)} {OPERATOR_LABELS[rule.operator]}{' '}
                    <span className="tabular-nums">
                      {rule.threshold.toFixed(metricPrecision(metrics, rule.metricKey))}
                      {metricUnit(metrics, rule.metricKey)
                        ? ` ${metricUnit(metrics, rule.metricKey)}`
                        : ''}
                    </span>
                  </p>
                  <p className="mt-0.5 text-[11px] text-muted">
                    {rule.enabled ? t('alerts.ruleActive') : t('alerts.ruleDisabled')}
                  </p>
                </div>
                <Button
                  onClick={() => {
                    modify(rule)
                    setMetricKey(rule.metricKey)
                    setOperator(rule.operator)
                    setThreshold(String(rule.threshold))
                    setCooldownSeconds(String(rule.cooldownSeconds))
                    setHysteresis(String(rule.hysteresis))
                    setActionKind(rule.action.kind)
                    if (rule.action.kind === 'command') {
                      setCommandKey(rule.action.command)
                      setCommandValue(String(rule.action.args.value ?? ''))
                    }
                    if (rule.action.kind === 'widget')
                      setWidgetChoice(rule.action.dashboardId + '|' + rule.action.widgetId)
                  }}
                >
                  Modifier
                </Button>
                <Button disabled={busy} onClick={() => void toggleRule(rule)}>
                  {rule.enabled ? <Bell size={13} /> : <BellOff size={13} />}
                  {rule.enabled ? t('alerts.disable') : t('alerts.enable')}
                </Button>
                <Button
                  variant="ghost"
                  className="text-danger hover:bg-danger/10 hover:text-danger"
                  disabled={busy}
                  onClick={() => void deleteRule(rule)}
                  aria-label={t('alerts.deleteRule')}
                >
                  <Trash2 size={13} />
                </Button>
              </li>
            ))}
          </ul>
        )}

        <div className="grid gap-3 sm:grid-cols-6">
          <label className="flex flex-col gap-1 text-[11px] text-muted">
            {t('alerts.metric')}
            <select
              className="rounded-md border border-border bg-base px-2.5 py-2 text-xs text-primary outline-none focus:border-accent"
              value={effectiveMetricKey}
              onChange={(event) => setMetricKey(event.target.value)}
            >
              {metricKeys.map((key) => (
                <option key={key} value={key}>
                  {metricLabel(metrics, key)}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-[11px] text-muted">
            Hystérésis
            <input
              type="number"
              min="0"
              step="any"
              value={hysteresis}
              onChange={(event) => setHysteresis(event.target.value)}
              className="rounded-md border border-border bg-base px-2.5 py-2 text-xs text-primary outline-none focus:border-accent"
            />
          </label>
          <label className="flex flex-col gap-1 text-[11px] text-muted">
            {t('alerts.cooldown')}
            <input
              type="number"
              min="0"
              max="604800"
              step="1"
              value={cooldownSeconds}
              onChange={(event) => setCooldownSeconds(event.target.value)}
              className="rounded-md border border-border bg-base px-2.5 py-2 text-xs text-primary outline-none focus:border-accent"
            />
          </label>
          <label className="flex flex-col gap-1 text-[11px] text-muted">
            {t('alerts.action')}
            <select
              value={actionKind}
              onChange={(event) =>
                setActionKind(event.target.value as 'notify' | 'command' | 'widget')
              }
              className="rounded-md border border-border bg-base px-2.5 py-2 text-xs text-primary outline-none focus:border-accent"
            >
              <option value="notify">{t('alerts.notify')}</option>
              <option value="command">{t('alerts.commandAction')}</option>
              <option value="widget">{t('alerts.widgetAction')}</option>
            </select>
          </label>
          {actionKind === 'command' ? (
            <>
              <label className="flex flex-col gap-1 text-[11px] text-muted">
                {t('alerts.commandKey')}
                <input
                  value={commandKey}
                  onChange={(event) => setCommandKey(event.target.value)}
                  placeholder={t('alerts.metricPlaceholder')}
                  className="rounded-md border border-border bg-base px-2.5 py-2 text-xs text-primary outline-none focus:border-accent"
                />
              </label>
              <label className="flex flex-col gap-1 text-[11px] text-muted">
                {t('alerts.commandValue')}
                <input
                  value={commandValue}
                  onChange={(event) => setCommandValue(event.target.value)}
                  placeholder={t('alerts.valuePlaceholder')}
                  className="rounded-md border border-border bg-base px-2.5 py-2 text-xs text-primary outline-none focus:border-accent"
                />
              </label>
            </>
          ) : null}
          {actionKind === 'widget' ? (
            <label className="flex flex-col gap-1 text-[11px] text-muted">
              Widget à afficher
              <select
                value={widgetChoice}
                onChange={(event) => setWidgetChoice(event.target.value)}
                className="rounded-md border border-border bg-base px-2.5 py-2 text-xs text-primary outline-none focus:border-accent"
              >
                <option value="">{t('widgetEditor.select')}</option>
                {widgetTargets.map((target) => (
                  <option
                    key={`${target.dashboardId}|${target.widgetId}`}
                    value={`${target.dashboardId}|${target.widgetId}`}
                  >
                    {target.dashboardName} · {target.title}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <label className="flex flex-col gap-1 text-[11px] text-muted">
            {t('alerts.operator')}
            <select
              className="rounded-md border border-border bg-base px-2.5 py-2 text-xs text-primary outline-none focus:border-accent"
              value={operator}
              onChange={(event) => setOperator(event.target.value as AlertOperator)}
            >
              {(Object.keys(OPERATOR_LABELS) as AlertOperator[]).map((key) => (
                <option key={key} value={key}>
                  {OPERATOR_LABELS[key]}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-[11px] text-muted">
            {t('alerts.value')}
            {metricUnit(metrics, effectiveMetricKey)
              ? ` (${metricUnit(metrics, effectiveMetricKey)})`
              : ''}
            <input
              type="number"
              inputMode="decimal"
              step="any"
              value={threshold}
              onChange={(event) => setThreshold(event.target.value)}
              className="rounded-md border border-border bg-base px-2.5 py-2 text-xs text-primary outline-none focus:border-accent"
              placeholder={t('alerts.secondsPlaceholder')}
            />
          </label>
          <div className="flex items-end">
            {editing && (
              <Button
                onClick={() => {
                  modify(null)
                  setThreshold('')
                }}
              >
                Annuler
              </Button>
            )}
            <Button
              variant="primary"
              disabled={
                busy ||
                threshold.trim() === '' ||
                (actionKind === 'command' && commandKey.trim() === '') ||
                (actionKind === 'widget' && !widgetChoice)
              }
              onClick={() => void addRule()}
            >
              <Plus size={14} />
              {editing ? 'Enregistrer la modification' : 'Ajouter le seuil'}
            </Button>
          </div>
        </div>

        <div>
          <p className="mb-2 text-[11px] font-medium tracking-wide text-muted uppercase">
            Derniers événements
          </p>
          {events.length === 0 ? (
            <p className="text-xs text-muted">{t('alerts.noHistory')}</p>
          ) : (
            <ul className="space-y-1.5">
              {events.slice(0, 8).map((event) => (
                <li
                  key={event.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-raised/30 px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs">
                      {metricLabel(metrics, event.metricKey)} {OPERATOR_LABELS[event.operator]}{' '}
                      <span className="tabular-nums">
                        {event.threshold.toFixed(metricPrecision(metrics, event.metricKey))}
                        {metricUnit(metrics, event.metricKey)
                          ? ` ${metricUnit(metrics, event.metricKey)}`
                          : ''}
                      </span>
                    </p>
                    <p className="text-[11px] text-muted">
                      Valeur {event.value.toFixed(metricPrecision(metrics, event.metricKey))}
                      {metricUnit(metrics, event.metricKey)
                        ? ` ${metricUnit(metrics, event.metricKey)}`
                        : ''}{' '}
                      · {formatDateTime(event.triggeredAt)}
                    </p>
                  </div>
                  <Badge tone={event.resolvedAt === null ? 'danger' : 'success'}>
                    {event.resolvedAt === null
                      ? 'Active'
                      : `Résolue ${formatDateTime(event.resolvedAt)}`}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </div>

        {notifications.length > 0 ? (
          <div>
            <p className="mb-2 text-[11px] font-medium tracking-wide text-muted uppercase">
              Historique des notifications
            </p>
            <ul className="space-y-1">
              {notifications.slice(0, 5).map((item) => (
                <li key={item.id} className="rounded-lg border border-border px-3 py-2">
                  <p className="text-xs font-medium">{item.title}</p>
                  <p className="text-[11px] text-muted">
                    {item.message} · {formatDateTime(item.createdAt)}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {executions.length > 0 ? (
          <div>
            <p className="mb-2 text-[11px] font-medium tracking-wide text-muted uppercase">
              Journal d’exécution
            </p>
            <ul className="space-y-1">
              {executions.slice(0, 5).map((entry) => (
                <li
                  key={entry.id}
                  className="flex justify-between gap-3 rounded-lg border border-border px-3 py-2 text-[11px]"
                >
                  <span>{entry.message}</span>
                  <span className="shrink-0 text-muted">{formatDateTime(entry.createdAt)}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </Card>
  )
}
