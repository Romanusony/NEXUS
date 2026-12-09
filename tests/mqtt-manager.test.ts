import { EventEmitter } from 'node:events'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import mqtt, { type MqttClient } from 'mqtt'
import type { DeviceRecord } from '../src/shared/types/project'
import type { DeviceRepository } from '../src/main/repositories/device-repository'
import { NexusDatabase } from '../src/main/db/database'
import { DeviceRepository as SqliteDeviceRepository } from '../src/main/repositories/device-repository'
import { TelemetryRepository } from '../src/main/repositories/telemetry-repository'

vi.mock('mqtt', () => ({ default: { connect: vi.fn() } }))
vi.mock('../src/main/core/logger', () => ({
  log: { info: vi.fn(), warn: vi.fn(), error: vi.fn() }
}))

class FakeMqttClient extends EventEmitter {
  connected = true
  subscribeAsync = vi.fn(async () => [])
  publishAsync = vi.fn(async () => undefined)
  endAsync = vi.fn(async () => undefined)
}

const device: DeviceRecord = {
  id: 'bca7df48-28c6-40ce-98d9-43db786969bf',
  projectId: null,
  projectName: null,
  name: 'Capteur de test',
  transport: 'mqtt',
  serialPort: null,
  serialBaud: null,
  mqttClientId: 'sensor-a',
  ip: null,
  mac: null,
  model: null,
  firmware: null,
  status: 'unknown',
  lastSeenAt: null,
  lastState: null,
  createdAt: 1,
  updatedAt: 1
}

describe('MqttManager guardes les messages entrants', () => {
  let fakeClient: FakeMqttClient
  let repository: Pick<
    DeviceRepository,
    'findByMqttClientId' | 'updateRuntimeState' | 'list' | 'updateStatus'
  >

  beforeEach(() => {
    vi.clearAllMocks()
    fakeClient = new FakeMqttClient()
    repository = {
      findByMqttClientId: vi.fn(() => device),
      updateRuntimeState: vi.fn(),
      list: vi.fn(() => []),
      updateStatus: vi.fn()
    }
    vi.mocked(mqtt.connect).mockReturnValue(fakeClient as unknown as MqttClient)
  })

  it('rejette un payload malformé sans faire tomber le client', async () => {
    const { MqttManager } = await import('../src/main/services/mqtt-manager')
    const manager = new MqttManager(repository as DeviceRepository)
    manager.start({ brokerUrl: 'mqtt://localhost:1883', username: 'nexus', password: 'secret' })
    fakeClient.emit('connect')
    fakeClient.emit('message', 'nexus/v1/sensor-a/telemetry', Buffer.from('{'))

    expect(manager.getDiagnostics().receivedMessages).toBe(1)
    expect(manager.getDiagnostics().rejectedMessages).toBe(1)
    expect(repository.updateRuntimeState).not.toHaveBeenCalled()
    await manager.disconnect()
  })

  it('limite les messages par appareil sans bloquer les autres appareils', async () => {
    const { MqttManager } = await import('../src/main/services/mqtt-manager')
    const manager = new MqttManager(repository as DeviceRepository)
    manager.start({ brokerUrl: 'mqtt://localhost:1883', username: 'nexus', password: 'secret' })
    fakeClient.emit('connect')
    const payload = Buffer.from(JSON.stringify({ schema: 1, values: { temperature: 21 } }))
    for (let count = 0; count < 21; count += 1) {
      fakeClient.emit('message', 'nexus/v1/sensor-a/telemetry', payload)
    }

    expect(manager.getDiagnostics().receivedMessages).toBe(21)
    expect(manager.getDiagnostics().rejectedMessages).toBe(1)
    expect(repository.updateRuntimeState).toHaveBeenCalledTimes(20)
    await manager.disconnect()
  })

  it('enregistre automatiquement un appareil inconnu puis notifie ses mesures', async () => {
    const { MqttManager } = await import('../src/main/services/mqtt-manager')
    let record: DeviceRecord | null = null
    const autoRepository = {
      findByMqttClientId: vi.fn(() => record),
      ensureByMqttClientId: vi.fn((mqttClientId: string) => {
        record = { ...device, id: 'new-device', name: mqttClientId, mqttClientId }
        return record
      }),
      updateRuntimeState: vi.fn(
        (
          _id: string,
          status: DeviceRecord['status'],
          at: number,
          state: Record<string, unknown>
        ) => {
          if (record) record = { ...record, status, lastSeenAt: at, lastState: state }
        }
      ),
      update: vi.fn(),
      list: vi.fn(() => []),
      updateStatus: vi.fn()
    }
    const manager = new MqttManager(autoRepository as unknown as DeviceRepository)
    const updates: DeviceRecord[] = []
    manager.onDeviceUpdate((item) => updates.push(item))
    manager.start({ brokerUrl: 'mqtt://localhost:1883', username: 'nexus', password: 'secret' })
    fakeClient.emit('connect')
    fakeClient.emit(
      'message',
      'nexus/v1/sensor-new/telemetry',
      Buffer.from(JSON.stringify({ schema: 1, values: { temperature: 19.5 } }))
    )

    expect(autoRepository.ensureByMqttClientId).toHaveBeenCalledWith('sensor-new')
    expect(manager.getDiagnostics().rejectedMessages).toBe(0)
    const last = updates.at(-1)
    expect(last?.mqttClientId).toBe('sensor-new')
    expect(last?.lastState?.telemetry).toEqual({ temperature: 19.5 })
    await manager.disconnect()
  })

  it('relie la réception MQTT aux écritures SQLite de télémétrie', async () => {
    const { MqttManager } = await import('../src/main/services/mqtt-manager')
    const db = new NexusDatabase(':memory:')
    const devices = new SqliteDeviceRepository(db)
    const telemetry = new TelemetryRepository(db)
    const manager = new MqttManager(devices, telemetry)
    manager.start({ brokerUrl: 'mqtt://localhost:1883', username: 'nexus', password: 'secret' })
    fakeClient.emit('connect')
    fakeClient.emit(
      'message',
      'nexus/v1/sensor-a/telemetry',
      Buffer.from(JSON.stringify({ schema: 1, ts: Date.now(), values: { temperature: 22.5 } }))
    )

    const device = devices.findByMqttClientId('sensor-a')
    expect(device?.status).toBe('online')
    expect(telemetry.list(device!.id, 6)).toMatchObject([{ metricKey: 'temperature', value: 22.5 }])
    expect(manager.getDiagnostics().receivedMessages).toBe(1)
    await manager.disconnect()
    db.close()
  })

  it('suit les transitions de déconnexion et de reconnexion', async () => {
    const { MqttManager } = await import('../src/main/services/mqtt-manager')
    const manager = new MqttManager(repository as DeviceRepository)
    manager.start({ brokerUrl: 'mqtt://localhost:1883', username: 'nexus', password: 'secret' })
    expect(manager.getDiagnostics().status).toBe('connecting')
    fakeClient.emit('connect')
    expect(manager.getDiagnostics().status).toBe('connected')
    expect(fakeClient.subscribeAsync).toHaveBeenCalledTimes(6)
    fakeClient.emit('offline')
    expect(manager.getDiagnostics().status).toBe('disconnected')
    fakeClient.emit('reconnect')
    expect(manager.getDiagnostics().status).toBe('reconnecting')
    fakeClient.emit('connect')
    expect(manager.getDiagnostics().status).toBe('connected')
    await manager.disconnect()
  })

  it('échoue proprement sans ACK après deux tentatives', async () => {
    vi.useFakeTimers()
    const { MqttManager } = await import('../src/main/services/mqtt-manager')
    const manager = new MqttManager(repository as DeviceRepository)
    manager.start({ brokerUrl: 'mqtt://localhost:1883', username: 'nexus', password: 'secret' })
    fakeClient.emit('connect')
    const command = manager.sendCommand('sensor-a', 'restart', {})
    const outcome = command.then(
      () => null,
      (error: unknown) => error
    )
    await vi.advanceTimersByTimeAsync(15_000)
    const error = await outcome
    expect(error).toBeInstanceOf(Error)
    expect((error as Error).message).toContain('Aucun acquittement reçu après 5 secondes.')
    expect(fakeClient.publishAsync).toHaveBeenCalledTimes(3)
    await manager.disconnect()
    vi.useRealTimers()
  })
})
