import type { MqttDeviceConfig } from '@shared/types/ipc'
import { AppError } from '../core/errors'
import type { NexusDatabase } from '../db/database'
import type { DeviceService } from './device-service'
import type { MqttManager } from './mqtt-manager'
import type { SerialManager } from './serial-manager'

interface StoredConfig {
  revision: number
  settings: Record<string, string | number | boolean>
}

export class MqttConfigService {
  constructor(
    private readonly database: NexusDatabase,
    private readonly devices: DeviceService,
    private readonly mqtt: MqttManager,
    private readonly serial: SerialManager | null = null
  ) {}

  start(): void {
    this.mqtt.onStatus((status) => {
      if (status.status === 'connected') void this.publishAllDesired()
    })
  }

  get(deviceId: string): MqttDeviceConfig {
    this.devices.get(deviceId)
    const stored = this.read(deviceId)
    const state = this.devices.get(deviceId).lastState?.configState
    const appliedRevision =
      state && typeof state === 'object' && 'revision' in state && 'applied' in state && state.applied
        ? Number(state.revision)
        : null
    return {
      revision: stored.revision,
      settings: stored.settings,
      appliedRevision,
      inSync: appliedRevision === stored.revision
    }
  }

  async set(deviceId: string, settings: Record<string, string | number | boolean>): Promise<MqttDeviceConfig> {
    const device = this.devices.get(deviceId)
    const current = this.read(deviceId)
    const next = { revision: current.revision + 1, settings }
    this.database.setSetting(this.key(deviceId), JSON.stringify(next))
    if (device.transport === 'serial') {
      if (!this.serial) throw new AppError('INTERNAL_ERROR', "Le transport USB n'est pas disponible.")
      await this.serial.publishConfig(device, next.revision, settings)
    } else {
      await this.mqtt.publishConfig(device.mqttClientId, next.revision, settings)
    }
    return this.get(deviceId)
  }

  private read(deviceId: string): StoredConfig {
    const raw = this.database.getSetting(this.key(deviceId))
    if (!raw) return { revision: 0, settings: {} }
    try {
      const parsed = JSON.parse(raw) as StoredConfig
      if (
        Number.isSafeInteger(parsed.revision) &&
        parsed.revision >= 0 &&
        parsed.settings &&
        typeof parsed.settings === 'object' &&
        !Array.isArray(parsed.settings)
      ) {
        return parsed
      }
    } catch {
      // Ignore a damaged local entry; the next save will replace it.
    }
    throw new AppError('INTERNAL_ERROR', 'La configuration MQTT locale est illisible.')
  }

  private key(deviceId: string): string {
    return `mqtt:device-config:${deviceId}`
  }

  private async publishAllDesired(): Promise<void> {
    const devices = this.devices.list().filter((d) => d.transport !== 'serial')
    await Promise.allSettled(
      devices.map(async (device) => {
        const desired = this.read(device.id)
        if (desired.revision > 0) {
          await this.mqtt.publishConfig(device.mqttClientId, desired.revision, desired.settings)
        }
      })
    )
  }
}
