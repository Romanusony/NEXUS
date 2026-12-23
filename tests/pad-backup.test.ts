import { it, expect, vi } from 'vitest'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { NexusDatabase } from '../src/main/db/database'
import { SettingsService } from '../src/main/services/settings-service'
import { BackupService } from '../src/main/services/backup-service'
const dialog = vi.hoisted(() => ({ showOpenDialog: vi.fn(), showSaveDialog: vi.fn() }))
vi.mock('electron', () => ({ dialog, BrowserWindow: { getFocusedWindow: () => null } }))
vi.mock('../src/main/core/logger', () => ({ log: { warn: vi.fn() } }))
it('restaure les profils et les liaisons de widgets Govee depuis le JSON', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'nexus-profile-'))
  const file = join(directory, 'backup.json')
  const db = new NexusDatabase(':memory:')
  try {
    const settings = new SettingsService(db)
    const service = new BackupService(db, settings)
    settings.update({
      padProfiles: [
        {
          name: 'Audio',
          keys: [
            {
              name: 'Pause',
              icon: 'II',
              press: [{ type: 'Multimédia', value: 'pause' }],
              release: []
            }
          ]
        }
      ]
    })
    const layout = JSON.stringify([
      {
        i: 'ble',
        x: 0,
        y: 0,
        w: 4,
        h: 5,
        type: 'govee-control',
        config: { goveeId: '111111111111' }
      }
    ])
    db.run(
      "INSERT INTO dashboards(id,name,is_default,layout_json,created_at,updated_at) VALUES ('a','Test',1,?,1,1)",
      layout
    )
    dialog.showSaveDialog.mockResolvedValue({ filePath: file })
    await service.exportAppData()
    settings.update({ padProfiles: [] })
    db.run('DELETE FROM dashboards')
    dialog.showOpenDialog.mockResolvedValue({ filePaths: [file] })
    await service.importAppData()
    expect(settings.get().padProfiles?.[0].keys[0].press[0].value).toBe('pause')
    expect(new SettingsService(db).get()).toEqual(settings.get())
    expect(
      db.get<{ layout_json: string }>('SELECT layout_json FROM dashboards')?.layout_json
    ).toContain('111111111111')
  } finally {
    db.close()
    await rm(directory, { recursive: true, force: true })
  }
})
