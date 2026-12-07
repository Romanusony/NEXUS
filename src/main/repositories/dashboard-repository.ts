import { randomUUID } from 'node:crypto'
import type { NexusDatabase, SqlValue } from '../db/database'
import type { DashboardLayoutItem, DashboardRecord } from '@shared/types/dashboard'

interface DashboardRow {
  id: string
  name: string
  is_default: number
  project_id: string | null
  layout_json: string
  created_at: number
  updated_at: number
}

function parseLayout(raw: string): DashboardLayoutItem[] {
  try {
    const value = JSON.parse(raw)
    if (!Array.isArray(value)) return []
    return value as DashboardLayoutItem[]
  } catch {
    return []
  }
}

function map(row: DashboardRow): DashboardRecord {
  return {
    id: row.id,
    name: row.name,
    isDefault: row.is_default === 1,
    projectId: row.project_id,
    layout: parseLayout(row.layout_json),
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

const SELECT = `SELECT id, name, is_default, project_id, layout_json, created_at, updated_at FROM dashboards`

export interface DashboardCreateData {
  name: string
  projectId: string | null
  isDefault: boolean
  layout: DashboardLayoutItem[]
}

export interface DashboardUpdateData {
  name?: string
  projectId?: string | null
  isDefault?: boolean
  layout?: DashboardLayoutItem[]
}

export class DashboardRepository {
  constructor(private readonly db: NexusDatabase) {}

  list(): DashboardRecord[] {
    return this.db.all<DashboardRow>(`${SELECT} ORDER BY is_default DESC, updated_at DESC, name ASC`).map(map)
  }

  get(id: string): DashboardRecord | null {
    const row = this.db.get<DashboardRow>(`${SELECT} WHERE id = ?`, id)
    return row ? map(row) : null
  }

  create(data: DashboardCreateData): DashboardRecord {
    const id = randomUUID()
    const now = Date.now()
    if (data.isDefault) this.db.run('UPDATE dashboards SET is_default = 0 WHERE is_default = 1')
    this.db.run(
      `INSERT INTO dashboards (id, name, is_default, project_id, layout_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      id,
      data.name,
      data.isDefault ? 1 : 0,
      data.projectId,
      JSON.stringify(data.layout),
      now,
      now
    )
    const created = this.get(id)
    if (!created) throw new Error('Tableau de bord introuvable après création.')
    return created
  }

  update(id: string, patch: DashboardUpdateData): DashboardRecord | null {
    const fields: string[] = []
    const params: SqlValue[] = []
    if (patch.name !== undefined) { fields.push('name = ?'); params.push(patch.name) }
    if (patch.projectId !== undefined) { fields.push('project_id = ?'); params.push(patch.projectId) }
    if (patch.layout !== undefined) { fields.push('layout_json = ?'); params.push(JSON.stringify(patch.layout)) }
    if (patch.isDefault !== undefined) { fields.push('is_default = ?'); params.push(patch.isDefault ? 1 : 0) }
    if (fields.length === 0) return this.get(id)
    fields.push('updated_at = ?')
    params.push(Date.now(), id)
    if (patch.isDefault === true) this.db.run('UPDATE dashboards SET is_default = 0 WHERE is_default = 1 AND id <> ?', id)
    this.db.run(`UPDATE dashboards SET ${fields.join(', ')} WHERE id = ?`, ...params)
    return this.get(id)
  }

  delete(id: string): boolean {
    return this.db.run('DELETE FROM dashboards WHERE id = ?', id).changes > 0
  }

  count(): number {
    const row = this.db.get<{ count: number }>('SELECT COUNT(*) as count FROM dashboards')
    return row?.count ?? 0
  }
}
