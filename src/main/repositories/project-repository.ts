import { randomUUID } from 'node:crypto'
import { projectIconSchema, type ProjectIcon } from '@shared/schemas/project-type'
import type { ProjectUpdateInput } from '@shared/schemas/project'
import type { ProjectRecord } from '@shared/types/project'
import type { NexusDatabase, SqlValue } from '../db/database'

interface ProjectRow {
  id: string
  type_id: string
  name: string
  description: string
  icon: string
  config_json: string
  created_at: number
  updated_at: number
  archived_at: number | null
  device_count: number
}

export interface ProjectCreateData {
  typeId: string
  name: string
  description: string
  icon: ProjectIcon
  config: Record<string, unknown>
}

function parseConfig(raw: string): Record<string, unknown> {
  try {
    const value = JSON.parse(raw)
    return value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {}
  } catch {
    return {}
  }
}

function mapProject(row: ProjectRow): ProjectRecord {
  const icon = projectIconSchema.safeParse(row.icon)
  return {
    id: row.id,
    typeId: row.type_id,
    name: row.name,
    description: row.description,
    icon: icon.success ? icon.data : 'cpu',
    config: parseConfig(row.config_json),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    archivedAt: row.archived_at,
    deviceCount: row.device_count
  }
}

const SELECT_PROJECT = `
  SELECT
    p.id, p.type_id, p.name, p.description, p.icon, p.config_json,
    p.created_at, p.updated_at, p.archived_at,
    (SELECT COUNT(*) FROM devices d WHERE d.project_id = p.id) AS device_count
  FROM projects p
`

export class ProjectRepository {
  constructor(private readonly db: NexusDatabase) {}

  list(): ProjectRecord[] {
    return this.db
      .all<ProjectRow>(
        `${SELECT_PROJECT} WHERE p.archived_at IS NULL ORDER BY p.updated_at DESC, p.name ASC`
      )
      .map(mapProject)
  }

  get(id: string): ProjectRecord | null {
    const row = this.db.get<ProjectRow>(`${SELECT_PROJECT} WHERE p.id = ?`, id)
    return row ? mapProject(row) : null
  }

  create(data: ProjectCreateData): ProjectRecord {
    const id = randomUUID()
    const now = Date.now()

    this.db.run(
      `INSERT INTO projects
         (id, type_id, name, description, icon, config_json, created_at, updated_at, archived_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
      id,
      data.typeId,
      data.name,
      data.description,
      data.icon,
      JSON.stringify(data.config),
      now,
      now
    )

    const created = this.get(id)
    if (!created) {
      throw new Error('Le projet créé est introuvable.')
    }
    return created
  }

  update(id: string, patch: ProjectUpdateInput): ProjectRecord | null {
    const fields: string[] = []
    const params: SqlValue[] = []

    if (patch.name !== undefined) {
      fields.push('name = ?')
      params.push(patch.name)
    }
    if (patch.description !== undefined) {
      fields.push('description = ?')
      params.push(patch.description)
    }
    if (patch.icon !== undefined) {
      fields.push('icon = ?')
      params.push(patch.icon)
    }

    if (fields.length > 0) {
      fields.push('updated_at = ?')
      params.push(Date.now(), id)
      this.db.run(`UPDATE projects SET ${fields.join(', ')} WHERE id = ?`, ...params)
    }

    return this.get(id)
  }

  delete(id: string): boolean {
    return this.db.run('DELETE FROM projects WHERE id = ?', id).changes > 0
  }

  countByType(typeId: string): number {
    const row = this.db.get<{ count: number }>(
      'SELECT COUNT(*) AS count FROM projects WHERE type_id = ? AND archived_at IS NULL',
      typeId
    )
    return row?.count ?? 0
  }
}
