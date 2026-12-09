import { existsSync } from 'node:fs'
import { delimiter, join } from 'node:path'
import { app } from 'electron'

export function findMosquitto(): string | null {
  const candidates = [
    ...(app.isPackaged ? [join(process.resourcesPath, 'mosquitto', 'mosquitto.exe')] : []),
    join(process.cwd(), 'vendor', 'mosquitto', 'mosquitto.exe'),
    ...(process.env['PATH'] ?? '')
      .split(delimiter)
      .filter(Boolean)
      .map((folder) => join(folder, 'mosquitto.exe')),
    join(process.env['ProgramFiles'] ?? 'C:\\Program Files', 'mosquitto', 'mosquitto.exe'),
    join(
      process.env['ProgramFiles(x86)'] ?? 'C:\\Program Files (x86)',
      'mosquitto',
      'mosquitto.exe'
    )
  ]
  return candidates.find((candidate) => existsSync(candidate)) ?? null
}
