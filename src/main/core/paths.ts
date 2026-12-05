import { app } from 'electron'
import { join } from 'node:path'

export function getAssetPath(...segments: string[]): string {
  const base = app.isPackaged ? process.resourcesPath : app.getAppPath()
  return join(base, 'assets', ...segments)
}

export function getDatabasePath(): string {
  return join(app.getPath('userData'), 'nexus.db')
}
