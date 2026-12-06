import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { DeviceRecord } from '../src/shared/types/project'
import type { DeviceService } from '../src/main/services/device-service'
import type { MqttManager, PhotoTransferMessage } from '../src/main/services/mqtt-manager'
import { DevicePhotoService } from '../src/main/services/device-photo-service'

const device: DeviceRecord = {
  id: 'bca7df48-28c6-40ce-98d9-43db786969bf',
  projectId: null,
  projectName: null,
  name: 'Cadre photo',
  transport: 'mqtt',
  serialPort: null,
  serialBaud: null,
  mqttClientId: 'cadre-photo-01',
  ip: null,
  mac: null,
  model: null,
  firmware: null,
  status: 'online',
  lastSeenAt: 1,
  lastState: null,
  createdAt: 1,
  updatedAt: 1
}

describe('DevicePhotoService', () => {
  const listeners = new Map<string, (message: PhotoTransferMessage) => void>()

  const publishPhoto = vi.fn(
    async (clientId: string, suffix: string, payload: string | Buffer): Promise<void> => {
      if (suffix !== 'photos/request' || typeof payload !== 'string') {
        return
      }
      const request = JSON.parse(payload) as { id: string; action: string }
      let response: Record<string, unknown> | null = null
      if (request.action === 'list') {
        response = {
          schema: 1,
          id: request.id,
          action: 'list',
          ok: true,
          offset: 0,
          total: 1,
          photos: [{ name: 'IMG_0001.jpg', size: 1234 }]
        }
      } else if (request.action === 'upload_start') {
        response = { schema: 1, id: request.id, action: 'upload_start', ok: true }
      } else if (request.action === 'upload_finish') {
        response = {
          schema: 1,
          id: request.id,
          action: 'upload_finish',
          ok: true,
          name: 'IMG_0002.jpg'
        }
      }
      if (response) {
        const listener = listeners.get(`${clientId}:${request.id}`)
        const message = response
        queueMicrotask(() => listener?.({ kind: 'response', payload: message }))
      }
    }
  )

  const onPhotoTransfer = vi.fn(
    (
      clientId: string,
      transferId: string,
      listener: (message: PhotoTransferMessage) => void
    ): (() => void) => {
      const key = `${clientId}:${transferId}`
      listeners.set(key, listener)
      return () => listeners.delete(key)
    }
  )

  const devices = { get: vi.fn(() => device) }
  const service = new DevicePhotoService(
    { publishPhoto, onPhotoTransfer } as unknown as MqttManager,
    devices as unknown as DeviceService
  )

  beforeEach(() => {
    listeners.clear()
    publishPhoto.mockClear()
    onPhotoTransfer.mockClear()
    devices.get.mockClear()
  })

  it('publie la liste sur le clientId MQTT et non sur l’UUID interne', async () => {
    const photos = await service.list(device.id)

    expect(photos).toEqual([{ name: 'IMG_0001.jpg', size: 1234 }])
    expect(publishPhoto).toHaveBeenCalled()
    for (const call of publishPhoto.mock.calls) {
      expect(call[0]).toBe(device.mqttClientId)
    }
  })

  it('envoie les blocs de photo au clientId MQTT', async () => {
    const result = await service.upload(
      device.id,
      Buffer.from([0xff, 0xd8, 0xff, 0x00]).toString('base64')
    )

    expect(result).toEqual({ name: 'IMG_0002.jpg' })
    const chunks = publishPhoto.mock.calls.filter((call) =>
      String(call[1]).startsWith('photos/upload/')
    )
    expect(chunks).toHaveLength(1)
    expect(chunks[0]?.[0]).toBe(device.mqttClientId)
  })
})
