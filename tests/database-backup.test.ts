import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { migrations } from '../src/main/db/migrations'
import { NexusDatabase } from '../src/main/db/database'

const temporaryDirectories: string[] = []

afterEach(async () => {
  await Promise.all(
    temporaryDirectories
      .splice(0)
      .map((directory) => rm(directory, { recursive: true, force: true }))
  )
})

describe('sauvegarde SQLite', () => {
  it('exporte une base cohérente qui se rouvre avec ses données', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'nexus-backup-'))
    temporaryDirectories.push(directory)
    const path = join(directory, 'nexus.db')
    const source = new NexusDatabase(':memory:')
    source.setSetting('backup.test', 'preserved')
    await source.backupTo(path)
    source.close()

    const restored = new NexusDatabase(path)
    expect(restored.getSetting('backup.test')).toBe('preserved')
    expect(
      restored.get<{ version: number }>('SELECT MAX(version) AS version FROM schema_migrations')
        ?.version
    ).toBe(migrations.at(-1)?.version)
    expect(restored.all('SELECT * FROM reminder_deliveries')).toEqual([])
    restored.close()
  })
})
