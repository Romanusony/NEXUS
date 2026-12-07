import { randomUUID } from 'node:crypto'
import type { NexusDatabase, SqlValue } from '../db/database'
import {
  ALERT_OPERATORS,
  type AlertEvent,
  type AlertEventListQuery,
  type AlertOperator,
  type AlertRule
} from '@shared/types/alert'

interface AlertRuleRow {
  id: string
  device_id: string
  metric_key: string
  operator: string
  threshold: number
  enabled: number
  created_at: number
  updated_at: number
}

interface AlertEventRow {
  id: string
  rule_id: string
  device_id: string
  metric_key: string
  operator: string
  threshold: number
  value: number
  triggered_at: number
  resolved_at: number | null
}

export interface AlertRuleCreateData {
  deviceId: string
  metricKey: string
  operator: AlertOperator
  threshold: number
  enabled: boolean
}

export interface AlertRuleUpdateData {
  metricKey?: string
  operator?: AlertOperator
  threshold?: number
  enabled?: boolean
}

export interface AlertEventCreateData {
  ruleId: string
  deviceId: string
  metricKey: string
  operator: AlertOperator
  threshold: number
  value: number
  triggeredAt: number
}

function parseOperator(raw: string): AlertOperator {
  return (ALERT_OPERATORS as readonly string[]).includes(raw) ? (raw as AlertOperator) : 'gt'
}

function mapRule(row: AlertRuleRow): AlertRule {
  return {
    id: row.id,
    deviceId: row.device_id,
    metricKey: row.metric_key,
    operator: parseOperator(row.operator),
    threshold: row.threshold,
    enabled: row.enabled === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

function mapEvent(row: AlertEventRow): AlertEvent {
  return {
    id: row.id,
    ruleId: row.rule_id,
    deviceId: row.device_id,
    metricKey: row.metric_key,
    operator: parseOperator(row.operator),
    threshold: row.threshold,
    value: row.value,
    triggeredAt: row.triggered_at,
    resolvedAt: row.resolved_at
  }
}

const SELECT_RULE = `
  SELECT id, device_id, metric_key, operator, threshold, enabled, created_at, updated_at
  FROM alert_rules
`

const SELECT_EVENT = `
  SELECT id, rule_id, device_id, metric_key, operator, threshold, value, triggered_at, resolved_at
  FROM alert_events
`

export class AlertRepository {
  constructor(private readonly db: NexusDatabase) {}

  listRules(deviceId?: string): AlertRule[] {
    if (deviceId) {
      return this.db
        .all<AlertRuleRow>(`${SELECT_RULE} WHERE device_id = ? ORDER BY created_at ASC`, deviceId)
        .map(mapRule)
    }
    return this.db.all<AlertRuleRow>(`${SELECT_RULE} ORDER BY created_at ASC`).map(mapRule)
  }

  getRule(id: string): AlertRule | null {
    const row = this.db.get<AlertRuleRow>(`${SELECT_RULE} WHERE id = ?`, id)
    return row ? mapRule(row) : null
  }

  createRule(data: AlertRuleCreateData): AlertRule {
    const id = randomUUID()
    const now = Date.now()
    this.db.run(
      `INSERT INTO alert_rules
         (id, device_id, metric_key, operator, threshold, enabled, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      data.deviceId,
      data.metricKey,
      data.operator,
      data.threshold,
      data.enabled ? 1 : 0,
      now,
      now
    )
    const created = this.getRule(id)
    if (!created) throw new Error('Règle d’alerte introuvable après création.')
    return created
  }

  updateRule(id: string, patch: AlertRuleUpdateData): AlertRule | null {
    const fields: string[] = []
    const params: SqlValue[] = []
    if (patch.metricKey !== undefined) {
      fields.push('metric_key = ?')
      params.push(patch.metricKey)
    }
    if (patch.operator !== undefined) {
      fields.push('operator = ?')
      params.push(patch.operator)
    }
    if (patch.threshold !== undefined) {
      fields.push('threshold = ?')
      params.push(patch.threshold)
    }
    if (patch.enabled !== undefined) {
      fields.push('enabled = ?')
      params.push(patch.enabled ? 1 : 0)
    }
    if (fields.length === 0) return this.getRule(id)
    fields.push('updated_at = ?')
    params.push(Date.now(), id)
    this.db.run(`UPDATE alert_rules SET ${fields.join(', ')} WHERE id = ?`, ...params)
    return this.getRule(id)
  }

  deleteRule(id: string): boolean {
    return this.db.run('DELETE FROM alert_rules WHERE id = ?', id).changes > 0
  }

  listEvents(query: AlertEventListQuery = {}): AlertEvent[] {
    const clauses: string[] = []
    const params: SqlValue[] = []
    if (query.deviceId) {
      clauses.push('device_id = ?')
      params.push(query.deviceId)
    }
    if (query.activeOnly) clauses.push('resolved_at IS NULL')
    const where = clauses.length > 0 ? ` WHERE ${clauses.join(' AND ')}` : ''
    params.push(query.limit ?? 50)
    return this.db
      .all<AlertEventRow>(
        `${SELECT_EVENT}${where} ORDER BY triggered_at DESC LIMIT ?`,
        ...params
      )
      .map(mapEvent)
  }

  getEvent(id: string): AlertEvent | null {
    const row = this.db.get<AlertEventRow>(`${SELECT_EVENT} WHERE id = ?`, id)
    return row ? mapEvent(row) : null
  }

  findActiveEvent(ruleId: string): AlertEvent | null {
    const row = this.db.get<AlertEventRow>(
      `${SELECT_EVENT} WHERE rule_id = ? AND resolved_at IS NULL ORDER BY triggered_at DESC LIMIT 1`,
      ruleId
    )
    return row ? mapEvent(row) : null
  }

  createEvent(data: AlertEventCreateData): AlertEvent {
    const id = randomUUID()
    this.db.run(
      `INSERT INTO alert_events
         (id, rule_id, device_id, metric_key, operator, threshold, value, triggered_at, resolved_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
      id,
      data.ruleId,
      data.deviceId,
      data.metricKey,
      data.operator,
      data.threshold,
      data.value,
      data.triggeredAt
    )
    const row = this.db.get<AlertEventRow>(`${SELECT_EVENT} WHERE id = ?`, id)
    if (!row) throw new Error('Événement d’alerte introuvable après création.')
    return mapEvent(row)
  }

  resolveEvent(id: string, resolvedAt = Date.now()): boolean {
    return (
      this.db.run('UPDATE alert_events SET resolved_at = ? WHERE id = ? AND resolved_at IS NULL', resolvedAt, id)
        .changes > 0
    )
  }
}
