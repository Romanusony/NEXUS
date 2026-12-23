import { describe, expect, it, vi } from 'vitest'
import { NexusDatabase } from '../src/main/db/database'
import { SettingsService } from '../src/main/services/settings-service'
import { ReminderService } from '../src/main/services/reminder-service'
import { NtfyService } from '../src/main/services/ntfy-service'
import { DeviceRepository } from '../src/main/repositories/device-repository'

vi.mock('../src/main/core/logger', () => ({ log: { warn: vi.fn(), error: vi.fn() } }))

function setup() {
  let now = new Date(2026, 1, 2, 9, 0).getTime()
  const db = new NexusDatabase(':memory:')
  const settings = new SettingsService(db)
  settings.update({ ntfyEnabled: true, ntfyTopic: 'test-nexus' })
  const ntfy = new NtfyService(settings, new DeviceRepository(db))
  const publish = vi.spyOn(ntfy, 'publish').mockResolvedValue(undefined)
  const native = vi.fn(() => true)
  const service = () =>
    new ReminderService(db, settings, ntfy, { now: () => now, showNotification: native })
  const input = {
    title: 'Échéance',
    message: 'Vérification',
    dueAt: now + 4567,
    enabled: true,
    daysOfWeek: [1, 3],
    recurrence: 'none' as const
  }
  return {
    db,
    settings,
    service,
    publish,
    native,
    input,
    at: (value: number) => {
      now = value
    }
  }
}
describe('Planification des rappels', () => {
  it('respecte les millisecondes et déduplique après réouverture', async () => {
    const { db, input, service, at, publish, native } = setup()
    const scheduler = service()
    expect(scheduler.create(input).nextDueAt).toBe(input.dueAt)
    at(input.dueAt - 1)
    await scheduler.tick()
    expect(native).not.toHaveBeenCalled()
    at(input.dueAt)
    await Promise.all([scheduler.tick(), scheduler.tick(), service().tick()])
    at(input.dueAt + 7 * 86400000)
    await service().tick()
    expect(publish).toHaveBeenCalledExactlyOnceWith(
      'test-nexus',
      input.title,
      input.message,
      expect.anything()
    )
    expect(native).toHaveBeenCalledExactlyOnceWith(input.title, input.message)
    expect(scheduler.list()[0]).toMatchObject({
      nextDueAt: null,
      delivery: { ntfy: 'sent', native: 'sent' }
    })
    expect(db.all('SELECT * FROM notifications')).toHaveLength(1)
    db.close()
  })
  it('rattrape le dernier jour coché et conserve le jour hebdomadaire', async () => {
    const { db, input, service, at, native } = setup()
    const s = service()
    s.create({ ...input, recurrence: 'weekly', daysOfWeek: [] })
    s.create({ ...input, recurrence: 'daily' })
    at(input.dueAt + 2 * 86400000)
    await s.tick()
    expect(native).toHaveBeenCalledTimes(2)
    expect(s.list().map((r) => r.nextDueAt)).toEqual([
      input.dueAt + 7 * 86400000,
      input.dueAt + 7 * 86400000
    ])
    db.close()
  })
  it('applique un changement d’heure et ne rejoue pas le rappel quotidien', async () => {
    const { db, service, at, native, settings } = setup()
    settings.update({ scheduledNotificationEnabled: true, scheduledNotificationTime: '10:00' })
    const s = service()
    await s.tick()
    settings.update({ scheduledNotificationTime: '09:30' })
    at(+new Date(2026, 1, 2, 9, 15))
    await s.tick()
    expect(s.list()[0].nextDueAt).toBe(+new Date(2026, 1, 2, 9, 30))
    at(+new Date(2026, 1, 2, 9, 30))
    await s.tick()
    at(+new Date(2026, 1, 2, 10, 0))
    await service().tick()
    expect(native).toHaveBeenCalledTimes(1)
    db.close()
  })
  it('isole une panne ntfy sans renvoyer la notification native', async () => {
    const { db, input, service, at, publish, native } = setup()
    const s = service()
    publish.mockRejectedValue(new Error('offline'))
    s.create(input)
    at(input.dueAt)
    await s.tick()
    await s.tick()
    expect(native).toHaveBeenCalledTimes(1)
    expect(s.list()[0].delivery).toEqual({ ntfy: 'failed', native: 'sent' })
    db.close()
  })
})
