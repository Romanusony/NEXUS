export const ALERT_OPERATORS = ['gt', 'gte', 'lt', 'lte'] as const

export type AlertOperator = (typeof ALERT_OPERATORS)[number]

export interface AlertRule {
  id: string
  deviceId: string
  metricKey: string
  operator: AlertOperator
  threshold: number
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
