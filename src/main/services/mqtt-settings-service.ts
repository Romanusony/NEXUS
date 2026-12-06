import { randomBytes } from 'node:crypto'
import { safeStorage } from 'electron'
import type { MqttConnectionInput, MqttConnectionSettings } from '@shared/types/ipc'
import { mqttConnectionSchema } from '@shared/schemas/mqtt'
import type { NexusDatabase } from '../db/database'

const SETTINGS_KEY = 'mqtt.connection'
const DEVICE_ACCOUNT_KEY = 'mqtt.device-account'
const DEVICE_USERNAME = 'nexus-device'

interface StoredMqttSettings {
  brokerUrl: string
  username: string
  encryptedPassword: string
}

interface StoredDeviceAccount {
  username: string
  encryptedPassword: string
}

export interface DeviceAccount {
  username: string
  password: string
}

export class MqttSettingsService {
  constructor(private readonly db: NexusDatabase) {}

  getPublicSettings(): MqttConnectionSettings {
    const stored = this.readStored()
    return {
      brokerUrl: stored?.brokerUrl ?? 'mqtt://127.0.0.1:1883',
      username: stored?.username ?? '',
      configured: Boolean(stored)
    }
  }

  async getCredentials(): Promise<MqttConnectionInput | null> {
    const stored = this.readStored()
    if (!stored) return null
    if (!(await safeStorage.isAsyncEncryptionAvailable())) {
      throw new Error('Le chiffrement Windows des identifiants MQTT est indisponible.')
    }
    const encryptedPassword = Buffer.from(stored.encryptedPassword, 'base64')
    const decrypted = await safeStorage.decryptStringAsync(encryptedPassword)
    const password = decrypted.shouldReEncrypt
      ? (await safeStorage.decryptStringAsync(encryptedPassword)).result
      : decrypted.result
    const credentials = {
      brokerUrl: stored.brokerUrl,
      username: stored.username,
      password
    }
    return mqttConnectionSchema.parse(credentials)
  }

  async getDeviceAccount(): Promise<DeviceAccount | null> {
    const raw = this.db.getSetting(DEVICE_ACCOUNT_KEY)
    if (!raw) return null
    try {
      const value: unknown = JSON.parse(raw)
      if (!value || typeof value !== 'object') return null
      const candidate = value as Partial<StoredDeviceAccount>
      if (
        typeof candidate.username !== 'string' ||
        candidate.username.trim().length === 0 ||
        typeof candidate.encryptedPassword !== 'string'
      ) {
        return null
      }
      if (!(await safeStorage.isAsyncEncryptionAvailable())) {
        throw new Error('Le chiffrement Windows des identifiants MQTT est indisponible.')
      }
      const encryptedPassword = Buffer.from(candidate.encryptedPassword, 'base64')
      const decrypted = await safeStorage.decryptStringAsync(encryptedPassword)
      const password = decrypted.shouldReEncrypt
        ? (await safeStorage.decryptStringAsync(encryptedPassword)).result
        : decrypted.result
      return { username: candidate.username, password }
    } catch {
      return null
    }
  }

  async getOrCreateDeviceAccount(): Promise<DeviceAccount> {
    const existing = await this.getDeviceAccount()
    const appUsername = this.readStored()?.username
    if (existing && (!appUsername || existing.username !== appUsername)) return existing
    if (!(await safeStorage.isAsyncEncryptionAvailable())) {
      throw new Error('Le chiffrement Windows des identifiants MQTT est indisponible.')
    }
    const username = appUsername === DEVICE_USERNAME ? `${DEVICE_USERNAME}-esp` : DEVICE_USERNAME
    const password = randomBytes(32).toString('base64url')
    const stored: StoredDeviceAccount = {
      username,
      encryptedPassword: (await safeStorage.encryptStringAsync(password)).toString('base64')
    }
    this.db.setSetting(DEVICE_ACCOUNT_KEY, JSON.stringify(stored))
    return { username, password }
  }

  async save(input: MqttConnectionInput): Promise<MqttConnectionSettings> {
    const valid = mqttConnectionSchema.parse(input)
    if (!(await safeStorage.isAsyncEncryptionAvailable())) {
      throw new Error('Le chiffrement Windows des identifiants MQTT est indisponible.')
    }
    const stored: StoredMqttSettings = {
      brokerUrl: valid.brokerUrl,
      username: valid.username,
      encryptedPassword: (await safeStorage.encryptStringAsync(valid.password)).toString('base64')
    }
    this.db.setSetting(SETTINGS_KEY, JSON.stringify(stored))
    return this.getPublicSettings()
  }

  clear(): void {
    this.db.run('DELETE FROM app_settings WHERE key = ?', SETTINGS_KEY)
  }

  private readStored(): StoredMqttSettings | null {
    const raw = this.db.getSetting(SETTINGS_KEY)
    if (!raw) return null
    try {
      const value: unknown = JSON.parse(raw)
      if (!value || typeof value !== 'object') return null
      const candidate = value as Partial<StoredMqttSettings>
      if (
        typeof candidate.brokerUrl !== 'string' ||
        typeof candidate.username !== 'string' ||
        typeof candidate.encryptedPassword !== 'string'
      )
        return null
      if (
        !mqttConnectionSchema.safeParse({
          brokerUrl: candidate.brokerUrl,
          username: candidate.username,
          password: 'stored-secret-placeholder'
        }).success
      ) return null
      return candidate as StoredMqttSettings
    } catch {
      return null
    }
  }
}
