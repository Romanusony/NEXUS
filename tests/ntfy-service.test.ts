import { afterEach, describe, expect, it, vi } from 'vitest'
import { NexusDatabase } from '../src/main/db/database'
import { DeviceRepository } from '../src/main/repositories/device-repository'
import { NtfyService } from '../src/main/services/ntfy-service'
import { SettingsService } from '../src/main/services/settings-service'
import type { AlertEvent } from '../src/shared/types/alert'

vi.mock('../src/main/core/logger', () => ({
  log: { info: vi.fn(), warn: vi.fn(), error: vi.fn() }
}))

function setup(): {
  db: NexusDatabase
  settings: SettingsService
  service: NtfyService
  deviceId: string
} {
  const db = new NexusDatabase(':memory:')
  const settings = new SettingsService(db)
  const devices = new DeviceRepository(db)
  const service = new NtfyService(settings, devices)
  const device = devices.create({
    projectId: null,
    name: 'Station météo',
    transport: 'mqtt',
    mqttClientId: 'station-meteo',
    serialPort: null,
    serialBaud: null,
    ip: null,
    mac: null,
    model: null,
    firmware: null
  })
  return { db, settings, service, deviceId: device.id }
}

function alertEvent(deviceId: string, overrides: Partial<AlertEvent> = {}): AlertEvent {
  return {
    id: 'event-1',
    ruleId: 'rule-1',
    deviceId,
    metricKey: 'temperature',
    operator: 'gt',
    threshold: 30,
    value: 31.5,
    triggeredAt: Date.UTC(2026, 11, 7, 10, 30, 0),
    resolvedAt: null,
    ...overrides
  }
}

function okResponse(): Response {
  return new Response('ok', { status: 200 })
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('notifications NTFY', () => {
  it('ne fait aucun appel réseau quand NTFY est désactivé', async () => {
    const { db, service, deviceId } = setup()
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    await service.notify({ type: 'triggered', event: alertEvent(deviceId) })
    expect(fetchMock).not.toHaveBeenCalled()
    db.close()
  })

  it('ne fait aucun appel réseau sans topic', async () => {
    const { db, settings, service, deviceId } = setup()
    settings.update({ ntfyEnabled: false })
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    await service.notify({ type: 'triggered', event: alertEvent(deviceId) })
    expect(fetchMock).not.toHaveBeenCalled()
    db.close()
  })

  it('envoie un déclenchement au serveur et au topic configurés', async () => {
    const { db, settings, service, deviceId } = setup()
    settings.update({
      ntfyEnabled: true,
      ntfyServer: 'https://ntfy.example.com/base/',
      ntfyTopic: 'nexus-alertes-test'
    })
    const fetchMock = vi.fn().mockResolvedValue(okResponse())
    vi.stubGlobal('fetch', fetchMock)

    await service.notify({ type: 'triggered', event: alertEvent(deviceId) })

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0] as [URL, RequestInit]
    expect(url.toString()).toBe('https://ntfy.example.com/base/nexus-alertes-test')
    expect(init.method).toBe('POST')
    expect(init.headers).toMatchObject({ Priority: 'high', Tags: 'warning' })
    expect(String(init.body)).toContain('Station météo : Température > 30 °C')
    expect(String(init.body)).toContain('Valeur mesurée : 31,5 °C')
    db.close()
  })

  it('ignore les résolutions d’alerte', async () => {
    const { db, settings, service, deviceId } = setup()
    settings.update({ ntfyEnabled: true, ntfyTopic: 'nexus-alertes-test' })
    const fetchMock = vi.fn().mockResolvedValue(okResponse())
    vi.stubGlobal('fetch', fetchMock)

    await service.notify({
      type: 'resolved',
      event: alertEvent(deviceId, { resolvedAt: Date.now() })
    })
    expect(fetchMock).not.toHaveBeenCalled()
    db.close()
  })

  it('envoie une notification de test et signale les erreurs HTTP', async () => {
    const { db, settings, service } = setup()
    await expect(service.sendTest()).rejects.toThrow(/topic NTFY/)

    settings.update({ ntfyTopic: 'nexus-alertes-test' })
    const fetchMock = vi.fn().mockResolvedValue(okResponse())
    vi.stubGlobal('fetch', fetchMock)
    await expect(service.sendTest()).resolves.toEqual({ ok: true })
    expect(String(fetchMock.mock.calls[0][1].body)).toContain('notifications NTFY')

    fetchMock.mockResolvedValue(new Response('forbidden', { status: 403 }))
    await expect(service.sendTest()).rejects.toThrow(/HTTP 403/)
    db.close()
  })
})
