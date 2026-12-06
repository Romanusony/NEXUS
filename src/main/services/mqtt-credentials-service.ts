import { randomBytes } from 'node:crypto'
import type { MqttDeviceCredentials } from '@shared/types/ipc'
import { AppError } from '../core/errors'
import type { DeviceService } from './device-service'
import type { BrokerSupervisor } from '../mqtt/broker-supervisor'

export class MqttCredentialsService {
  constructor(
    private readonly devices: DeviceService,
    private readonly broker: BrokerSupervisor
  ) {}

  async provisionDevice(deviceId: string): Promise<MqttDeviceCredentials> {
    const device = this.devices.get(deviceId)
    const password = randomBytes(32).toString('base64url')
    try {
      const endpoint = await this.broker.provisionDevice(device.mqttClientId, password)
      return {
        mqttClientId: device.mqttClientId,
        host: endpoint.host,
        port: endpoint.port,
        password
      }
    } catch (error) {
      throw new AppError(
        'VALIDATION_ERROR',
        error instanceof Error
          ? error.message
          : 'Impossible de créer les identifiants MQTT de cet appareil.'
      )
    }
  }
}
