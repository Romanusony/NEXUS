import { DatabaseSync } from 'node:sqlite'
import { describe, expect, it } from 'vitest'
import { migrations } from '../src/main/db/migrations'

function createDatabase(): DatabaseSync {
  const db = new DatabaseSync(':memory:')
  db.exec('PRAGMA foreign_keys = ON;')
  for (const migration of migrations) {
    migration.up(db)
  }
  return db
}

function insertType(db: DatabaseSync): void {
  db.prepare(
    `INSERT INTO project_types
       (id, version, name, description, icon, category, definition_json, builtin, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    'weather-station',
    1,
    'Station météo',
    '',
    'cloud-sun',
    'Environnement',
    '{}',
    1,
    Date.now(),
    Date.now()
  )
}

describe('migrations SQLite', () => {
  it('crée les tables du socle et des projets', () => {
    const db = createDatabase()
    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
      .all()
      .map((row) => (row as { name: string }).name)

    expect(tables).toEqual(
      expect.arrayContaining(['app_settings', 'project_types', 'projects', 'devices', 'dashboards'])
    )
    db.close()
  })

  it('impose l’unicité des identifiants MQTT', () => {
    const db = createDatabase()
    insertType(db)

    const now = Date.now()
    db.prepare(
      `INSERT INTO projects (id, type_id, name, description, icon, config_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run('p1', 'weather-station', 'Projet', '', 'cpu', '{}', now, now)

    const insertDevice = (id: string, clientId: string): void => {
      db.prepare(
        `INSERT INTO devices
           (id, project_id, name, mqtt_client_id, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, 'unknown', ?, ?)`
      ).run(id, 'p1', id, clientId, now, now)
    }

    insertDevice('d1', 'esp32-01')
    expect(() => insertDevice('d2', 'esp32-01')).toThrow()
    db.close()
  })

  it('refuse un projet dont le type est inconnu', () => {
    const db = createDatabase()
    const now = Date.now()

    expect(() =>
      db
        .prepare(
          `INSERT INTO projects (id, type_id, name, description, icon, config_json, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run('p1', 'inconnu', 'Projet', '', 'cpu', '{}', now, now)
    ).toThrow()
    db.close()
  })

  it('détache les appareils quand leur projet est supprimé', () => {
    const db = createDatabase()
    insertType(db)
    const now = Date.now()

    db.prepare(
      `INSERT INTO projects (id, type_id, name, description, icon, config_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run('p1', 'weather-station', 'Projet', '', 'cpu', '{}', now, now)

    db.prepare(
      `INSERT INTO devices
         (id, project_id, name, mqtt_client_id, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'unknown', ?, ?)`
    ).run('d1', 'p1', 'ESP32', 'esp32-01', now, now)

    db.prepare('DELETE FROM projects WHERE id = ?').run('p1')

    const row = db.prepare('SELECT project_id FROM devices WHERE id = ?').get('d1') as
      { project_id: string | null } | undefined

    expect(row?.project_id).toBeNull()
    db.close()
  })
})
