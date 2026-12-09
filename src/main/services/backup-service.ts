import { app, BrowserWindow, dialog } from 'electron'
import { copyFile, mkdir } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import type { NexusDatabase } from '../db/database'
import { migrations } from '../db/migrations'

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
}
