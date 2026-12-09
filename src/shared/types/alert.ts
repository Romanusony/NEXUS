export const ALERT_OPERATORS = ['gt', 'gte', 'lt', 'lte'] as const

export type AlertOperator = (typeof ALERT_OPERATORS)[number]

export type AlertAction =
  | { kind: 'notify' }
  | { kind: 'command'; command: string; args: Record<string, string | number | boolean> }
  | { kind: 'widget'; dashboardId: string; widgetId: string }

export interface AlertRule {
  id: string
  deviceId: string
  metricKey: string
  operator: AlertOperator
  threshold: number
  hysteresis: number
  cooldownSeconds: number
  action: AlertAction
  enabled: boolean
  createdAt: number
  updatedAt: number
}

export interface AlertEvent {
  id: string
  ruleId: string
  deviceId: string
  metricKey: string
  operator: AlertOperator
  threshold: number
  value: number
  triggeredAt: number
  resolvedAt: number | null
}

export interface AlertNotification {
  type: 'triggered' | 'resolved'
  event: AlertEvent
}

export interface AlertEventListQuery {
  deviceId?: string
  limit?: number
  activeOnly?: boolean
}

export interface AlertNotificationRecord {
  id: string
  severity: string
  title: string
  message: string
  deviceId: string | null
  ruleId: string | null
  readAt: number | null
  createdAt: number
}

export interface RuleExecutionRecord {
  id: string
  ruleId: string | null
  deviceId: string | null
  kind: string
  status: string
  message: string
  createdAt: number
}
