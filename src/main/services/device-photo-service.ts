import { randomUUID } from 'node:crypto'
import { AppError } from '../core/errors'
import type { DeviceService } from './device-service'
import type { MqttManager, PhotoTransferMessage } from './mqtt-manager'

const MAX_UPLOAD_BYTES = 1_500 * 1024
const MAX_PREVIEW_BYTES = 8 * 1024 * 1024
const CHUNK_BYTES = 768

export interface DevicePhoto {
  name: string
  size: number
}

function safePhotoName(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= 120 && !value.includes('..') &&
    !value.includes('/') && !value.includes('\\') &&
    [...value].every((character) => character.charCodeAt(0) >= 32 && character.charCodeAt(0) !== 127)
}

export class DevicePhotoService {
  constructor(private readonly mqtt: MqttManager, private readonly devices: DeviceService) {}

  private request(deviceId: string, id: string, action: string, fields: Record<string, unknown> = {}, timeoutMs = 15_000): Promise<Record<string, unknown>> {
    const device = this.devices.get(deviceId)
    const clientId = device.mqttClientId
    return new Promise((resolve, reject) => {
      let done = false
      let unsubscribe = (): void => undefined
      const finish = (error?: Error, payload?: Record<string, unknown>): void => {
        if (done) return
        done = true
        clearTimeout(timer)
        unsubscribe()
        if (error) reject(error)
        else resolve(payload ?? {})
      }
      const timer = setTimeout(() => finish(new AppError('MQTT_COMMAND_FAILED', 'Le cadre n’a pas répondu à la demande photo.')), timeoutMs)
      unsubscribe = this.mqtt.onPhotoTransfer(clientId, id, (message: PhotoTransferMessage) => {
        if (message.kind !== 'response' || message.payload['action'] !== action) return
        if (message.payload['ok'] !== true) {
          finish(new AppError('MQTT_COMMAND_FAILED', String(message.payload['error'] ?? 'Le cadre a refusé la demande.')))
          return
        }
        finish(undefined, message.payload)
      })
      void this.mqtt.publishPhoto(clientId, 'photos/request', JSON.stringify({ schema: 1, id, action, ...fields }))
        .catch((error: unknown) => finish(error instanceof Error ? error : new Error('Publication MQTT impossible.')))
    })
  }

  async list(deviceId: string): Promise<DevicePhoto[]> {
    this.devices.get(deviceId)
    const result: DevicePhoto[] = []
    let total = 0
    for (let offset = 0; offset < 1500; offset += 8) {
      const page = await this.request(deviceId, randomUUID(), 'list', { offset, limit: 8 })
      const photos = page['photos']
      if (!Array.isArray(photos) || typeof page['total'] !== 'number' || !Number.isSafeInteger(page['total'])) {
        throw new AppError('INTERNAL_ERROR', 'La liste de photos reçue du cadre est invalide.')
      }
      total = page['total']
      for (const entry of photos) {
        if (!entry || typeof entry !== 'object') throw new AppError('INTERNAL_ERROR', 'Entrée photo invalide.')
        const photo = entry as Record<string, unknown>
        if (!safePhotoName(photo['name']) || typeof photo['size'] !== 'number' || !Number.isSafeInteger(photo['size']) || photo['size'] < 0) {
          throw new AppError('INTERNAL_ERROR', 'Métadonnées photo invalides.')
        }
        result.push({ name: photo['name'], size: photo['size'] })
      }
      if (result.length >= total || photos.length === 0) break
    }
    if (total > result.length) throw new AppError('MQTT_COMMAND_FAILED', 'La liste est incomplète ; réessaie de l’actualiser.')
    return result
  }

  async preview(deviceId: string, name: string): Promise<{ mime: string; base64: string }> {
    if (!safePhotoName(name)) throw new AppError('VALIDATION_ERROR', 'Nom de photo invalide.')
    const device = this.devices.get(deviceId)
    const clientId = device.mqttClientId
    const id = randomUUID()
    return new Promise((resolve, reject) => {
      let done = false
      let started = false
      let size = 0
      let totalChunks = 0
      let mime = ''
      const chunks = new Map<number, Buffer>()
      let unsubscribe = (): void => undefined
      const finish = (error?: Error, value?: { mime: string; base64: string }): void => {
        if (done) return
        done = true
        clearTimeout(timer)
        unsubscribe()
        if (error) reject(error)
        else resolve(value!)
      }
      const timer = setTimeout(() => finish(new AppError('MQTT_COMMAND_FAILED', 'Le transfert de l’aperçu a expiré.')), 120_000)
      unsubscribe = this.mqtt.onPhotoTransfer(clientId, id, (message) => {
        if (message.kind === 'chunk') {
          if (!started || message.index < 0 || message.index >= totalChunks || message.bytes.length > CHUNK_BYTES) {
            finish(new AppError('INTERNAL_ERROR', 'Bloc de photo MQTT invalide.'))
            return
          }
          chunks.set(message.index, message.bytes)
          return
        }
        const response = message.payload
        if (response['action'] !== 'preview') return
        if (response['ok'] !== true) {
          finish(new AppError('MQTT_COMMAND_FAILED', String(response['error'] ?? 'Aperçu refusé par le cadre.')))
        } else if (response['phase'] === 'start') {
          if (started || !Number.isSafeInteger(response['size']) || !Number.isSafeInteger(response['chunks']) ||
              typeof response['mime'] !== 'string' || !['image/jpeg', 'image/png'].includes(response['mime'])) {
            finish(new AppError('INTERNAL_ERROR', 'En-tête de photo invalide.'))
            return
          }
          size = response['size'] as number
          totalChunks = response['chunks'] as number
          mime = response['mime']
          started = true
          if (size < 0 || size > MAX_PREVIEW_BYTES || totalChunks !== Math.ceil(size / CHUNK_BYTES)) {
            finish(new AppError('VALIDATION_ERROR', 'La photo dépasse la taille maximale d’aperçu de 8 Mo.'))
          }
        } else if (response['phase'] === 'done') {
          const ordered: Buffer[] = []
          for (let index = 0; index < totalChunks; index += 1) {
            const chunk = chunks.get(index)
            if (!chunk) { finish(new AppError('MQTT_COMMAND_FAILED', 'Un bloc de la photo manque ; réessaie l’aperçu.')); return }
            ordered.push(chunk)
          }
          const bytes = Buffer.concat(ordered)
          if (!started || bytes.length !== size) { finish(new AppError('INTERNAL_ERROR', 'La taille de la photo reçue est incorrecte.')); return }
          finish(undefined, { mime, base64: bytes.toString('base64') })
        }
      })
      void this.mqtt.publishPhoto(clientId, 'photos/request', JSON.stringify({ schema: 1, id, action: 'preview', name }))
        .catch((error: unknown) => finish(error instanceof Error ? error : new Error('Publication MQTT impossible.')))
    })
  }

  async upload(deviceId: string, jpegBase64: string): Promise<{ name: string }> {
    const device = this.devices.get(deviceId)
    const clientId = device.mqttClientId
    const bytes = Buffer.from(jpegBase64, 'base64')
    if (bytes.length < 3 || bytes.length > MAX_UPLOAD_BYTES || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) {
      throw new AppError('VALIDATION_ERROR', 'Choisis une image JPEG de 1,5 Mo maximum.')
    }
    const id = randomUUID()
    await this.request(deviceId, id, 'upload_start', { size: bytes.length, chunks: Math.ceil(bytes.length / CHUNK_BYTES) })
    for (let offset = 0, index = 0; offset < bytes.length; offset += CHUNK_BYTES, index += 1) {
      await this.mqtt.publishPhoto(clientId, `photos/upload/${id}/${index}`, bytes.subarray(offset, Math.min(offset + CHUNK_BYTES, bytes.length)))
    }
    const response = await this.request(deviceId, id, 'upload_finish', {}, 30_000)
    const name = response['name']
    if (!safePhotoName(name)) throw new AppError('INTERNAL_ERROR', 'Le cadre n’a pas renvoyé le nom de la photo ajoutée.')
    return { name }
  }

  async delete(deviceId: string, name: string): Promise<{ deleted: boolean }> {
    if (!safePhotoName(name)) throw new AppError('VALIDATION_ERROR', 'Nom de photo invalide.')
    await this.request(deviceId, randomUUID(), 'delete', { name })
    return { deleted: true }
  }
}
