import { BUILTIN_PROJECT_TYPES } from '@shared/project-types/catalog'
import {
  projectTypeDefinitionSchema,
  type ProjectTypeDefinition
} from '@shared/schemas/project-type'
import type { NexusDatabase } from '../db/database'

interface ProjectTypeRow {
  definition_json: string
  builtin: number
}

export class ProjectTypeRepository {
  constructor(private readonly db: NexusDatabase) {}

  seedBuiltins(): void {
    const now = Date.now()

    this.db.transaction(() => {
      for (const definition of BUILTIN_PROJECT_TYPES) {
        const valid = projectTypeDefinitionSchema.parse(definition)
        this.db.run(
          `INSERT INTO project_types
             (id, version, name, description, icon, category, definition_json, builtin, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             version = excluded.version,
             name = excluded.name,
             description = excluded.description,
             icon = excluded.icon,
             category = excluded.category,
             definition_json = excluded.definition_json,
             builtin = 1,
             updated_at = excluded.updated_at`,
          valid.id,
          valid.version,
          valid.name,
          valid.description,
          valid.icon,
          valid.category,
          JSON.stringify(valid),
          now,
          now
        )
      }
    })
  }

  list(): ProjectTypeDefinition[] {
    const rows = this.db.all<ProjectTypeRow>(
      'SELECT definition_json, builtin FROM project_types ORDER BY builtin DESC, name ASC'
    )
    return rows.flatMap((row) => this.parse(row.definition_json))
  }

  get(id: string): ProjectTypeDefinition | null {
    const row = this.db.get<ProjectTypeRow>(
      'SELECT definition_json, builtin FROM project_types WHERE id = ?',
      id
    )
    if (!row) {
      return null
    }
    return this.parse(row.definition_json)[0] ?? null
  }

  isBuiltin(id: string): boolean {
    const row = this.db.get<{ builtin: number }>(
      'SELECT builtin FROM project_types WHERE id = ?',
      id
    )
    return row?.builtin === 1
  }

  exists(id: string): boolean {
    const row = this.db.get<{ id: string }>('SELECT id FROM project_types WHERE id = ?', id)
    return row !== undefined
  }

  create(definition: ProjectTypeDefinition): ProjectTypeDefinition {
    const valid = projectTypeDefinitionSchema.parse(definition)
    const now = Date.now()
    this.db.run(
      `INSERT INTO project_types
         (id, version, name, description, icon, category, definition_json, builtin, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
      valid.id,
      valid.version,
      valid.name,
      valid.description,
      valid.icon,
      valid.category,
      JSON.stringify(valid),
      now,
      now
    )
    return valid
  }

  update(id: string, definition: ProjectTypeDefinition): ProjectTypeDefinition | null {
    const valid = projectTypeDefinitionSchema.parse(definition)
    const now = Date.now()
    const result = this.db.run(
      `UPDATE project_types
         SET version = ?, name = ?, description = ?, icon = ?, category = ?, definition_json = ?, updated_at = ?
       WHERE id = ? AND builtin = 0`,
      valid.version,
      valid.name,
      valid.description,
      valid.icon,
      valid.category,
      JSON.stringify(valid),
      now,
      id
    )
    if (result.changes === 0) return null
    return this.get(valid.id) ?? valid
  }

  delete(id: string): boolean {
    const result = this.db.run('DELETE FROM project_types WHERE id = ? AND builtin = 0', id)
    return result.changes > 0
  }

  private parse(raw: string): ProjectTypeDefinition[] {
    try {
      const parsed = projectTypeDefinitionSchema.safeParse(JSON.parse(raw))
      return parsed.success ? [parsed.data] : []
    } catch {
      return []
    }
  }
}
