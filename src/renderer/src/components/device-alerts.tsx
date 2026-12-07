import { useCallback, useEffect, useMemo, useState } from 'react'
import { Bell, BellOff, Plus, Trash2 } from 'lucide-react'
import type { AlertEvent, AlertOperator, AlertRule } from '@shared/types/alert'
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
  const [rules, setRules] = useState<AlertRule[]>([])
  const [events, setEvents] = useState<AlertEvent[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [metricKey, setMetricKey] = useState(metrics[0]?.key ?? 'temperature')
  const [operator, setOperator] = useState<AlertOperator>('gt')
  const [threshold, setThreshold] = useState('')

  const metricKeys = useMemo(() => {
    const keys = metrics.map((metric) => metric.key)
    return keys.length > 0 ? keys : ['temperature', 'humidity', 'pressure', 'luminosity']
  }, [metrics])

  const effectiveMetricKey = metricKeys.includes(metricKey)
    ? metricKey
    : (metricKeys[0] ?? 'temperature')

  const load = useCallback(async (): Promise<void> => {
    try {
      const [nextRules, nextEvents] = await Promise.all([
        unwrap(window.nexus.alerts.listRules(device.id)),
        unwrap(window.nexus.alerts.listEvents({ deviceId: device.id, limit: 20 }))
      ])
      setRules(nextRules)
      setEvents(nextEvents)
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
        window.nexus.alerts.listEvents({ deviceId: device.id, limit: 20 })
      ])
        .then(([rulesResult, eventsResult]) => {
          if (!active) return
          if (!rulesResult.ok) {
            setError(rulesResult.error.message)
          } else if (!eventsResult.ok) {
            setError(eventsResult.error.message)
          } else {
            setRules(rulesResult.data)
            setEvents(eventsResult.data)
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
      setError('Le seuil doit être un nombre valide.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      await unwrap(
        window.nexus.alerts.createRule({
          deviceId: device.id,
          metricKey: effectiveMetricKey,
          operator,
          threshold: value,
          enabled: true
        })
      )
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
        title="Alertes de seuil"
        description="Surveillance locale dans NEXUS : un événement est créé quand une mesure franchit le seuil, et résolu quand elle repasse en dessous."
        action={
          <Badge tone={activeCount > 0 ? 'danger' : 'neutral'}>
            {activeCount > 0 ? `${activeCount} active(s)` : 'Aucune alerte active'}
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
          <p className="text-xs text-muted">Chargement des alertes…</p>
        ) : rules.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border px-3 py-4 text-center text-xs text-muted">
            Aucune règle. Ajoutez un seuil pour être averti lorsqu’une mesure sort de la plage
            attendue.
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
                    {rule.enabled ? 'Règle active' : 'Règle désactivée'}
                  </p>
                </div>
                <Button disabled={busy} onClick={() => void toggleRule(rule)}>
                  {rule.enabled ? <Bell size={13} /> : <BellOff size={13} />}
                  {rule.enabled ? 'Désactiver' : 'Activer'}
                </Button>
                <Button
                  variant="ghost"
                  className="text-danger hover:bg-danger/10 hover:text-danger"
                  disabled={busy}
                  onClick={() => void deleteRule(rule)}
                  aria-label="Supprimer la règle"
                >
                  <Trash2 size={13} />
                </Button>
              </li>
            ))}
          </ul>
        )}

        <div className="grid gap-3 sm:grid-cols-4">
          <label className="flex flex-col gap-1 text-[11px] text-muted">
            Mesure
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
            Condition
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
            Seuil{metricUnit(metrics, effectiveMetricKey) ? ` (${metricUnit(metrics, effectiveMetricKey)})` : ''}
            <input
              type="number"
              inputMode="decimal"
              step="any"
              value={threshold}
              onChange={(event) => setThreshold(event.target.value)}
              className="rounded-md border border-border bg-base px-2.5 py-2 text-xs text-primary outline-none focus:border-accent"
              placeholder="Ex. 30"
            />
          </label>
          <div className="flex items-end">
            <Button
              variant="primary"
              disabled={busy || threshold.trim() === ''}
              onClick={() => void addRule()}
            >
              <Plus size={14} />
              Ajouter le seuil
            </Button>
          </div>
        </div>

        <div>
          <p className="mb-2 text-[11px] font-medium tracking-wide text-muted uppercase">
            Derniers événements
          </p>
          {events.length === 0 ? (
            <p className="text-xs text-muted">Aucun franchissement enregistré.</p>
          ) : (
            <ul className="space-y-1.5">
              {events.slice(0, 8).map((event) => (
                <li
                  key={event.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-raised/30 px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs">
                      {metricLabel(metrics, event.metricKey)}{' '}
                      {OPERATOR_LABELS[event.operator]}{' '}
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
      </div>
    </Card>
  )
}
