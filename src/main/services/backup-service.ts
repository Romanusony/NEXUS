import { app, BrowserWindow, dialog } from 'electron'
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import type { NexusDatabase } from '../db/database'
import { settingsSchema, DEFAULT_SETTINGS } from '@shared/schemas/settings'
import { dashboardLayoutSchema } from '@shared/schemas/dashboard'
import { z } from 'zod'
import { migrations } from '../db/migrations'

const appBackupSchema = z.object({
  format: z.literal('nexus-app-backup'),
  version: z.literal(1),
  exportedAt: z.number().int().nonnegative(),
  settings: settingsSchema,
  dashboards: z.array(z.object({
    name: z.string().min(1).max(80),
    projectId: z.string().uuid().nullable(),
    isDefault: z.boolean(),
    layout: dashboardLayoutSchema
  })).max(200)
}).strict()

export class BackupService {
  constructor(private readonly database: NexusDatabase) {}

  async export(): Promise<{ canceled: boolean; path?: string }> {
    const window = BrowserWindow.getFocusedWindow()
    const options = {
      title: 'Sauvegarder NEXUS',
      defaultPath: `NEXUS-${new Date().toISOString().slice(0, 10)}.db`,
      filters: [{ name: 'Sauvegarde NEXUS', extensions: ['db'] }]
    }
    const result = window
      ? await dialog.showSaveDialog(window, options)
      : await dialog.showSaveDialog(options)
    if (result.canceled || !result.filePath) return { canceled: true }
    await this.database.backupTo(result.filePath)
    return { canceled: false, path: result.filePath }
  }

  async restore(): Promise<{ canceled: boolean; restarting?: boolean }> {
    const window = BrowserWindow.getFocusedWindow()
    const options = {
      title: 'Restaurer une sauvegarde NEXUS',
      filters: [{ name: 'Sauvegarde NEXUS', extensions: ['db'] }],
      properties: ['openFile'] as Array<'openFile'>
    }
    const result = window
      ? await dialog.showOpenDialog(window, options)
      : await dialog.showOpenDialog(options)
    if (result.canceled || result.filePaths.length === 0) return { canceled: true }

    const source = result.filePaths[0]
    const candidate = new DatabaseSync(source, { readOnly: true })
    try {
      const integrity = candidate.prepare('PRAGMA integrity_check').get() as {
        integrity_check: string
      }
      const hasMigrations = candidate
        .prepare(
          "SELECT 1 AS ok FROM sqlite_master WHERE type='table' AND name='schema_migrations'"
        )
        .get()
      if (integrity.integrity_check !== 'ok' || !hasMigrations)
        throw new Error('Ce fichier n’est pas une sauvegarde NEXUS valide.')
      const version = candidate
        .prepare('SELECT MAX(version) AS version FROM schema_migrations')
        .get() as { version: number | null }
      if ((version.version ?? 0) > migrations.at(-1)!.version)
        throw new Error('Cette sauvegarde provient d’une version plus récente de NEXUS.')
    } finally {
      candidate.close()
    }

    const confirmation = window
      ? await dialog.showMessageBox(window, {
          type: 'warning',
          title: 'Confirmer la restauration',
          message: 'NEXUS va remplacer ses données par cette sauvegarde et redémarrer.',
          detail:
            'Une copie de la base actuelle sera conservée dans le dossier utilisateur de NEXUS.',
          buttons: ['Restaurer et redémarrer', 'Annuler'],
          defaultId: 1,
          cancelId: 1
        })
      : await dialog.showMessageBox({
          type: 'warning',
          title: 'Confirmer la restauration',
          message: 'NEXUS va remplacer ses données par cette sauvegarde et redémarrer.',
          detail:
            'Une copie de la base actuelle sera conservée dans le dossier utilisateur de NEXUS.',
          buttons: ['Restaurer et redémarrer', 'Annuler'],
          defaultId: 1,
          cancelId: 1
        })
    if (confirmation.response !== 0) return { canceled: true }

    const pending = join(dirname(this.database.path), 'nexus.restore-pending.db')
    await mkdir(dirname(pending), { recursive: true })
    await copyFile(source, pending)
    app.relaunch()
    app.quit()
    return { canceled: false, restarting: true }
  }

  async exportAppData(): Promise<{ canceled: boolean; path?: string }> {
    const window = BrowserWindow.getFocusedWindow()
    const options = {
      title: 'Exporter les reglages NEXUS',
      defaultPath: `NEXUS-reglages-${new Date().toISOString().slice(0, 10)}.json`,
      filters: [{ name: 'Sauvegarde NEXUS', extensions: ['json'] }]
    }
    const result = window ? await dialog.showSaveDialog(window, options) : await dialog.showSaveDialog(options)
    if (result.canceled || !result.filePath) return { canceled: true }

    const settingsRow = this.database.get<{ value: string }>('SELECT value FROM settings WHERE key = ?', 'settings')
    let settings = DEFAULT_SETTINGS
    if (settingsRow) {
      try {
        const parsed = settingsSchema.safeParse({ ...DEFAULT_SETTINGS, ...JSON.parse(settingsRow.value) })
        if (parsed.success) settings = parsed.data
      } catch { /* keep defaults */ }
    }
    const dashboards = this.database.all<{ name: string; project_id: string | null; is_default: number; layout_json: string }>(
      'SELECT name, project_id, is_default, layout_json FROM dashboards ORDER BY is_default DESC, updated_at DESC'
    ).flatMap((row) => {
      try {
        const layout = dashboardLayoutSchema.safeParse(JSON.parse(row.layout_json))
        if (!layout.success) return []
        return [{ name: row.name, projectId: row.project_id, isDefault: row.is_default === 1, layout: layout.data }]
      } catch { return [] }
    })

    const payload = {
      format: 'nexus-app-backup' as const,
      version: 1 as const,
      exportedAt: Date.now(),
      settings,
      dashboards
    }
    await writeFile(result.filePath, JSON.stringify(payload, null, 2) + '\n', 'utf8')
    return { canceled: false, path: result.filePath }
  }

  async importAppData(): Promise<{ canceled: boolean; path?: string }> {
    const window = BrowserWindow.getFocusedWindow()
    const options = {
      title: 'Importer des reglages NEXUS',
      filters: [{ name: 'Sauvegarde NEXUS', extensions: ['json'] }],
      properties: ['openFile'] as Array<'openFile'>
    }
    const result = window ? await dialog.showOpenDialog(window, options) : await dialog.showOpenDialog(options)
    if (result.canceled || result.filePaths.length === 0) return { canceled: true }
    const filePath = result.filePaths[0]!
    const raw = JSON.parse(await readFile(filePath, 'utf8')) as unknown
    const parsed = appBackupSchema.parse(raw)

    this.database.transaction(() => {
      this.database.run(
        "INSERT INTO settings(key, value, updated_at) VALUES ('settings', ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
        JSON.stringify(parsed.settings),
        Date.now()
      )
      this.database.run('DELETE FROM floating_widgets')
      this.database.run('DELETE FROM dashboards')
      const now = Date.now()
      for (const dashboard of parsed.dashboards) {
        this.database.run(
          "INSERT INTO dashboards (id, name, project_id, is_default, layout_json, created_at, updated_at) VALUES (lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-'||substr('89ab',abs(random())%4+1,1)||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6))), ?, ?, ?, ?, ?, ?)",
          dashboard.name,
          dashboard.projectId,
          dashboard.isDefault ? 1 : 0,
          JSON.stringify(dashboard.layout),
          now,
          now
        )
      }
    })
    // ensure one default
    const hasDefault = this.database.get<{ id: string }>('SELECT id FROM dashboards WHERE is_default = 1')
    const first = this.database.get<{ id: string }>('SELECT id FROM dashboards ORDER BY updated_at DESC LIMIT 1')
    if (!hasDefault && first) this.database.run('UPDATE dashboards SET is_default = 1 WHERE id = ?', first.id)
    return { canceled: false, path: filePath }
  }
}
