import { existsSync, mkdirSync, renameSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { DatabaseSync, backup } from 'node:sqlite'
import { getDatabasePath } from '../core/paths'
import { migrations } from './migrations'

export type SqlValue = string | number | bigint | null | Uint8Array

export interface RunResult {
  changes: number
}

export class NexusDatabase {
  readonly path: string
  private readonly db: DatabaseSync

  constructor(path = getDatabasePath()) {
    this.path = path
    if (path !== ':memory:') {
      mkdirSync(dirname(path), { recursive: true })
      const pendingRestore = join(dirname(path), 'nexus.restore-pending.db')
      if (existsSync(pendingRestore)) {
        if (existsSync(path)) renameSync(path, `${path}.before-restore-${Date.now()}`)
        rmSync(`${path}-wal`, { force: true })
        rmSync(`${path}-shm`, { force: true })
        renameSync(pendingRestore, path)
      }
    }

    this.db = new DatabaseSync(path)
    this.db.exec('PRAGMA journal_mode = WAL;')
    this.db.exec('PRAGMA synchronous = NORMAL;')
    this.db.exec('PRAGMA foreign_keys = ON;')
    this.db.exec('PRAGMA busy_timeout = 5000;')
    this.db.exec('PRAGMA temp_store = MEMORY;')

    this.migrate()
  }

  private migrate(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version    INTEGER PRIMARY KEY,
        name       TEXT NOT NULL,
        applied_at INTEGER NOT NULL
      );
    `)

    const applied = new Set(
      this.all<{ version: number }>('SELECT version FROM schema_migrations').map(
        (row) => row.version
      )
    )

    for (const migration of migrations) {
      if (applied.has(migration.version)) {
        continue
      }

      this.transaction(() => {
        migration.up(this.db)
        this.run(
          'INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)',
          migration.version,
          migration.name,
          Date.now()
        )
      })
    }
  }

  all<T>(sql: string, ...params: SqlValue[]): T[] {
    const statement = this.db.prepare(sql)
    return statement.all(...params) as unknown as T[]
  }

  get<T>(sql: string, ...params: SqlValue[]): T | undefined {
    const statement = this.db.prepare(sql)
    return statement.get(...params) as unknown as T | undefined
  }

  run(sql: string, ...params: SqlValue[]): RunResult {
    const statement = this.db.prepare(sql)
    const result = statement.run(...params)
    return { changes: Number(result.changes) }
  }

  exec(sql: string): void {
    this.db.exec(sql)
  }

  transaction<T>(callback: () => T): T {
    this.db.exec('BEGIN')
    try {
      const result = callback()
      this.db.exec('COMMIT')
      return result
    } catch (error) {
      this.db.exec('ROLLBACK')
      throw error
    }
  }

  getSetting(key: string): string | null {
    const row = this.get<{ value?: string }>('SELECT value FROM app_settings WHERE key = ?', key)
    return row?.value ?? null
  }

  setSetting(key: string, value: string): void {
    this.run(
      `INSERT INTO app_settings (key, value, updated_at)
       VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
      key,
      value,
      Date.now()
    )
  }

  close(): void {
    this.db.close()
  }

  async backupTo(path: string): Promise<void> {
    await backup(this.db, path)
  }
}
