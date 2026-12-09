import { AppError } from '../core/errors'
import type { AlertRepository } from '../repositories/alert-repository'
import type { DeviceRepository } from '../repositories/device-repository'
import type {
  AlertEvent,
  AlertAction,
  AlertEventListQuery,
  AlertNotification,
  AlertOperator
} from '@shared/types/alert'
import type { AlertRuleCreateInput, AlertRuleUpdateInput } from '@shared/schemas/alert'

export interface TelemetrySample {
  deviceId: string
  values: Record<string, number>
  receivedAt: number
}

function matches(operator: AlertOperator, value: number, threshold: number): boolean {
  switch (operator) {
    case 'gt':
      return value > threshold
    case 'gte':
      return value >= threshold
    case 'lt':
      return value < threshold
    case 'lte':
      return value <= threshold
  }
}

/**
 * Moteur d'alertes à seuils de NEXUS.
 *
 * Il s'agit du socle du futur moteur d'automatisations (phase 9) : chaque
 * télémétrie reçue est comparée aux règles actives, et un événement est créé à
 * chaque front montant. L'événement est résolu quand la condition redevient
 * fausse. L'état actif est persisté en base pour survivre à un redémarrage.
 */
export class AlertService {
  private readonly activeEvents = new Map<string, AlertEvent>()
  private readonly listeners = new Set<(notification: AlertNotification) => void>()
  private readonly commandListeners = new Set<
    (action: Extract<AlertAction, { kind: 'command' }>, event: AlertEvent) => Promise<void>
  >()
  private readonly widgetListeners = new Set<
    (action: Extract<AlertAction, { kind: 'widget' }>, event: AlertEvent) => void
  >()

  constructor(
    private readonly alerts: AlertRepository,
    private readonly devices: DeviceRepository
  ) {}

  onEvent(listener: (notification: AlertNotification) => void): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  onCommandAction(
    listener: (
      action: Extract<AlertAction, { kind: 'command' }>,
      event: AlertEvent
    ) => Promise<void>
  ): () => void {
    this.commandListeners.add(listener)
    return () => this.commandListeners.delete(listener)
  }

  onWidgetAction(
    listener: (action: Extract<AlertAction, { kind: 'widget' }>, event: AlertEvent) => void
  ): () => void {
    this.widgetListeners.add(listener)
    return () => this.widgetListeners.delete(listener)
  }

  listRules(deviceId?: string) {
    return this.alerts.listRules(deviceId)
  }

  listEvents(query: AlertEventListQuery = {}) {
    return this.alerts.listEvents(query)
  }

  listNotifications(deviceId?: string) {
    return this.alerts.listNotifications(deviceId)
  }

  listExecutions(deviceId?: string) {
    return this.alerts.listExecutions(deviceId)
  }

  createRule(input: AlertRuleCreateInput) {
    if (!this.devices.get(input.deviceId)) {
      throw new AppError('NOT_FOUND', 'L’appareil sélectionné est introuvable.')
    }
    return this.alerts.createRule({
      ...input,
      hysteresis: input.hysteresis ?? 0,
      cooldownSeconds: input.cooldownSeconds ?? 0,
      action:
        input.action?.kind === 'command'
          ? { ...input.action, args: input.action.args ?? {} }
          : input.action?.kind === 'widget'
            ? input.action
            : { kind: 'notify' },
      enabled: input.enabled ?? true
    })
  }

  updateRule(id: string, patch: AlertRuleUpdateInput) {
    const existing = this.alerts.getRule(id)
    if (!existing) throw new AppError('NOT_FOUND', 'Règle d’alerte introuvable.')

    const updated = this.alerts.updateRule(id, patch)
    if (!updated) throw new AppError('NOT_FOUND', 'Règle d’alerte introuvable.')

    const thresholdChanged =
      patch.threshold !== undefined || patch.operator !== undefined || patch.metricKey !== undefined
    if (patch.enabled === false || thresholdChanged) {
      this.resolveRule(id)
    }
    return updated
  }

  deleteRule(id: string): { deleted: boolean } {
    const existing = this.alerts.getRule(id)
    if (!existing) throw new AppError('NOT_FOUND', 'Règle d’alerte introuvable.')
    this.activeEvents.delete(id)
    return { deleted: this.alerts.deleteRule(id) }
  }

  handleTelemetry(sample: TelemetrySample): void {
    const rules = this.alerts.listRules(sample.deviceId).filter((rule) => rule.enabled)
    if (rules.length === 0) return

    for (const rule of rules) {
      const value = sample.values[rule.metricKey]
      if (typeof value !== 'number' || !Number.isFinite(value)) continue

      const activeEvent = this.activeEvents.get(rule.id) ?? this.findActiveEvent(rule.id)
      const condition = matches(rule.operator, value, rule.threshold)
      const releaseCondition =
        rule.operator === 'gt'
          ? value <= rule.threshold - rule.hysteresis
          : rule.operator === 'gte'
            ? value < rule.threshold - rule.hysteresis
            : rule.operator === 'lt'
              ? value >= rule.threshold + rule.hysteresis
              : value > rule.threshold + rule.hysteresis

      if (condition && !activeEvent) {
        const cooldownReady = this.alerts.isCooldownReady(
          rule.id,
          sample.receivedAt,
          rule.cooldownSeconds
        )
        if (!cooldownReady) continue
        const event = this.alerts.createEvent({
          ruleId: rule.id,
          deviceId: rule.deviceId,
          metricKey: rule.metricKey,
          operator: rule.operator,
          threshold: rule.threshold,
          value,
          triggeredAt: sample.receivedAt
        })
        this.alerts.markTriggered(rule.id, sample.receivedAt)
        this.activeEvents.set(rule.id, event)
        if (rule.action.kind === 'command') {
          for (const listener of this.commandListeners) {
            void listener(rule.action, event).catch(() => undefined)
          }
        }
        if (rule.action.kind === 'widget') {
          for (const listener of this.widgetListeners) listener(rule.action, event)
        }
        this.notify({ type: 'triggered', event })
      } else if (releaseCondition && activeEvent) {
        this.alerts.resolveEvent(activeEvent.id, sample.receivedAt)
        this.activeEvents.delete(rule.id)
        this.notify({ type: 'resolved', event: { ...activeEvent, resolvedAt: sample.receivedAt } })
      }
    }
  }

  private findActiveEvent(ruleId: string): AlertEvent | null {
    const event = this.alerts.findActiveEvent(ruleId)
    if (event) this.activeEvents.set(ruleId, event)
    return event
  }

  private resolveRule(ruleId: string): void {
    const active = this.alerts.findActiveEvent(ruleId)
    if (active) {
      this.alerts.resolveEvent(active.id)
      this.notify({ type: 'resolved', event: { ...active, resolvedAt: Date.now() } })
    }
    this.activeEvents.delete(ruleId)
  }

  private notify(notification: AlertNotification): void {
    for (const listener of this.listeners) listener(notification)
  }
}
