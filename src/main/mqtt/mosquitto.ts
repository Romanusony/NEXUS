import { existsSync } from 'node:fs'
import { delimiter, join } from 'node:path'

export function findMosquitto(): string | null {
  const candidates = [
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
