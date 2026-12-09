import { IPC_CHANNELS } from '@shared/constants/channels'
import { z } from 'zod'
import {
  alertEventsQuerySchema,
  alertRuleIdSchema,
  alertRuleInputSchema,
  alertRulesQuerySchema,
  alertRuleUpdateSchema
} from '@shared/schemas/alert'
import type { AlertRule } from '@shared/types/alert'
import { handle } from '../handle'
import type { AlertService } from '../../services/alert-service'

const updateEnvelope = z.object({ id: z.string().uuid(), patch: alertRuleUpdateSchema }).strict()

export function registerAlertHandlers(alerts: AlertService): void {
  handle<{ deviceId?: string }, AlertRule[]>(
    IPC_CHANNELS.ALERTS_RULES_LIST,
    alertRulesQuerySchema,
    ({ deviceId }) => alerts.listRules(deviceId)
  )

  handle(IPC_CHANNELS.ALERTS_RULES_CREATE, alertRuleInputSchema, (input) =>
    alerts.createRule(input)
  )

  handle<{ id: string; patch: unknown }, AlertRule>(
    IPC_CHANNELS.ALERTS_RULES_UPDATE,
    updateEnvelope,
    ({ id, patch }) => alerts.updateRule(id, patch as never)
  )

  handle<{ id: string }, { deleted: boolean }>(
    IPC_CHANNELS.ALERTS_RULES_DELETE,
    alertRuleIdSchema,
    ({ id }) => alerts.deleteRule(id)
  )

  handle(IPC_CHANNELS.ALERTS_EVENTS_LIST, alertEventsQuerySchema, (query) =>
    alerts.listEvents(query)
  )
  handle(IPC_CHANNELS.ALERTS_NOTIFICATIONS_LIST, alertRulesQuerySchema, ({ deviceId }) =>
    alerts.listNotifications(deviceId)
  )
  handle(IPC_CHANNELS.ALERTS_EXECUTIONS_LIST, alertRulesQuerySchema, ({ deviceId }) =>
    alerts.listExecutions(deviceId)
  )
}
