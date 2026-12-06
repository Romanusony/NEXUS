import type { MqttDeviceAccess } from '@shared/types/ipc'
import { AppError } from '../core/errors'
import type { MqttSettingsService } from './mqtt-settings-service'
import type { BrokerSupervisor } from '../mqtt/broker-supervisor'

/**
 * Expose le compte MQTT partagé que les ESP32 recopient dans leur firmware.
 * Chaque appareil reste isolé par son clientId grâce aux motifs ACL du broker.
 */
export class MqttCredentialsService {
  constructor(
    private readonly broker: BrokerSupervisor,
    private readonly settings: MqttSettingsService
  ) {}

  async getAccess(): Promise<MqttDeviceAccess> {
    try {
      const account = await this.settings.getOrCreateDeviceAccount()
      const endpoint = this.broker.getDeviceEndpoint()
      return {
        username: account.username,
        password: account.password,
        host: endpoint.host,
        port: endpoint.port
      }
    } catch (error) {
      throw new AppError(
        'VALIDATION_ERROR',
        error instanceof Error
          ? error.message
          : 'Impossible de lire les identifiants MQTT partagés.'
      )
    }
  }
}
