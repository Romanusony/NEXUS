import { randomUUID } from 'node:crypto'
import mqtt, { type MqttClient } from 'mqtt'
import type { MqttDiagnostics } from '@shared/types/ipc'
import type { DeviceRecord } from '@shared/types/project'
import type { DeviceUpdateInput } from '@shared/schemas/project'
import { mqttPayloadSchemas } from '@shared/schemas/mqtt'
import type { DeviceRepository } from '../repositories/device-repository'
import { log } from '../core/logger'
import { MqttMessageGuard } from './mqtt-message-guard'
import type { TelemetryRepository } from '../repositories/telemetry-repository'
import type { TelemetrySample } from './alert-service'

const BASE_SUBSCRIPTIONS = [
  { topic: 'nexus/v1/+/telemetry', qos: 0 as const },
  { topic: 'nexus/v1/+/state', qos: 1 as const },
  { topic: 'nexus/v1/+/event', qos: 1 as const },
  { topic: 'nexus/v1/+/command/ack', qos: 1 as const },
  { topic: 'nexus/v1/+/config/state', qos: 1 as const },
  { topic: 'nexus/v1/+/photos/#', qos: 1 as const }
]

export type PhotoTransferMessage =
  | { kind: 'response'; payload: Record<string, unknown> }
  | { kind: 'chunk'; index: number; bytes: Buffer }

type MqttStatus = MqttDiagnostics['status']
type AckPayload = ReturnType<typeof mqttPayloadSchemas.ack.parse>

interface PendingAck {
  deviceId: string
  resolve: (ack: AckPayload) => void
  reject: (error: Error) => void
}

export class MqttManager {
  private client: MqttClient | null = null
  private status: MqttStatus = 'not-configured'
  private brokerUrl: string | null = null
  private receivedMessages = 0
  private rejectedMessages = 0
  private lastMessageAt: number | null = null
  private lastError: string | null = null
  private readonly pendingAcks = new Map<string, PendingAck>()
  private readonly photoListeners = new Map<string, { deviceId: string; listener: (message: PhotoTransferMessage) => void }>()
  private readonly statusListeners = new Set<(status: MqttDiagnostics) => void>()
  private readonly deviceListeners = new Set<(device: DeviceRecord) => void>()
  private readonly telemetryListeners = new Set<(sample: TelemetrySample) => void>()
  private readonly messageGuard = new MqttMessageGuard()
  private presenceTimer: ReturnType<typeof setInterval> | null = null
  private stopping = false

  constructor(
    private readonly devices: DeviceRepository,
    private readonly telemetry: TelemetryRepository | null = null
  ) {}

  start(credentials: { brokerUrl: string; username: string; password: string }): void {
    this.stopClient()
    this.stopping = false
    this.brokerUrl = credentials.brokerUrl
    this.setStatus('connecting')
    const client = mqtt.connect(credentials.brokerUrl, {
      username: credentials.username,
      password: credentials.password,
      clientId: `nexus-${randomUUID()}`,
      clean: true,
      connectTimeout: 10_000,
      reconnectPeriod: 2_000,
      resubscribe: false,
      queueQoSZero: false,
      properties: { sessionExpiryInterval: 0 }
    })
    this.client = client

    client.on('connect', () => {
      this.lastError = null
      this.setStatus('connected')
      for (const subscription of BASE_SUBSCRIPTIONS) {
        void client
          .subscribeAsync(subscription.topic, { qos: subscription.qos })
          .catch((error: unknown) => {
            this.recordError(error, `MQTT subscription failed: ${subscription.topic}`)
          })
      }
    })
    client.on('reconnect', () => this.setStatus('reconnecting'))
    client.on('offline', () => this.setStatus('disconnected'))
    client.on('close', () => {
      if (!this.stopping) this.setStatus('reconnecting')
    })
    client.on('error', (error) => {
      this.recordError(error, 'MQTT connection error')
      if (!client.connected) this.setStatus('error')
    })
    client.on('message', (topic, payload) => this.routeMessage(topic, payload))

    this.presenceTimer ??= setInterval(() => this.refreshPresence(), 5_000)
  }

  async disconnect(): Promise<void> {
    this.stopping = true
    if (this.presenceTimer) clearInterval(this.presenceTimer)
    this.presenceTimer = null
    this.cancelPending('La connexion MQTT a été interrompue.')
    const client = this.client
    this.client = null
    if (client) {
      try {
        await client.endAsync(false)
      } catch (error) {
        this.recordError(error, 'MQTT disconnect error')
      }
    }
    this.brokerUrl = null
    this.setStatus('disconnected')
  }

  getDiagnostics(brokerInstalled = false, brokerManaged = false): MqttDiagnostics {
    return {
      status: this.status,
      brokerUrl: this.brokerUrl,
      brokerInstalled,
      brokerManaged,
      receivedMessages: this.receivedMessages,
      rejectedMessages: this.rejectedMessages,
      lastMessageAt: this.lastMessageAt,
      lastError: this.lastError,
      subscriptions: this.status === 'connected' ? BASE_SUBSCRIPTIONS.map((item) => item.topic) : []
    }
  }

  onStatus(listener: (status: MqttDiagnostics) => void): () => void {
    this.statusListeners.add(listener)
    return () => this.statusListeners.delete(listener)
  }

  onDeviceUpdate(listener: (device: DeviceRecord) => void): () => void {
    this.deviceListeners.add(listener)
    return () => this.deviceListeners.delete(listener)
  }

  onTelemetry(listener: (sample: TelemetrySample) => void): () => void {
    this.telemetryListeners.add(listener)
    return () => this.telemetryListeners.delete(listener)
  }

  async sendCommand(
    deviceId: string,
    command: string,
    args: Record<string, unknown>,
    id = randomUUID()
  ): Promise<AckPayload> {
    if (!this.client?.connected) throw new Error('NEXUS n’est pas connecté au broker MQTT.')
    const topic = `nexus/v1/${deviceId}/command`
    const payload = JSON.stringify({ schema: 1, id, cmd: command, args, ts: Date.now() })

    for (let attempt = 0; attempt < 3; attempt += 1) {
      const ackPromise = new Promise<AckPayload>((resolve, reject) => {
        const timer = setTimeout(() => {
          this.pendingAcks.delete(id)
          reject(new Error('Aucun acquittement reçu après 5 secondes.'))
        }, 5_000)
        this.pendingAcks.set(id, {
          deviceId,
          resolve: (ack) => {
            clearTimeout(timer)
            resolve(ack)
          },
          reject: (error) => {
            clearTimeout(timer)
            reject(error)
          }
        })
      })
      try {
        await this.client.publishAsync(topic, payload, { qos: 1, retain: false })
        const ack = await ackPromise
        return ack
      } catch (error) {
        const pending = this.pendingAcks.get(id)
        if (pending) {
          this.pendingAcks.delete(id)
          pending.reject(error instanceof Error ? error : new Error('Échec de publication MQTT.'))
        }
        await ackPromise.catch(() => undefined)
        if (attempt === 2) throw error
      }
    }
    throw new Error('La commande n’a pas reçu de réponse.')
  }

  async publishConfig(
    deviceId: string,
    revision: number,
    settings: Record<string, unknown>
  ): Promise<void> {
    if (!this.client?.connected) throw new Error('NEXUS n’est pas connecté au broker MQTT.')
    await this.client.publishAsync(
      `nexus/v1/${deviceId}/config`,
      JSON.stringify({ schema: 1, revision, settings, ts: Date.now() }),
      { qos: 1, retain: true }
    )
  }

  onPhotoTransfer(deviceId: string, transferId: string, listener: (message: PhotoTransferMessage) => void): () => void {
    const key = `${deviceId}:${transferId}`
    this.photoListeners.set(key, { deviceId, listener })
    return () => this.photoListeners.delete(key)
  }

  async publishPhoto(deviceId: string, suffix: string, payload: string | Buffer): Promise<void> {
    if (!this.client?.connected) throw new Error('NEXUS n’est pas connecté au broker MQTT.')
    if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(deviceId) || !/^photos\/(request|upload\/[0-9a-f-]{36}\/\d+)$/.test(suffix)) {
      throw new Error('Requête photo MQTT invalide.')
    }
    await this.client.publishAsync(`nexus/v1/${deviceId}/${suffix}`, payload, { qos: 1, retain: false })
  }


  handleSystemResume(): void {
    this.refreshPresence()
    const client = this.client
    if (!client || this.stopping) return
    if (client.connected) {
      this.setStatus('connected')
      return
    }
    log.info('System resumed; forcing MQTT reconnect')
    this.lastError = null
    this.setStatus('reconnecting')
    try {
      client.reconnect()
    } catch (error) {
      this.recordError(error, 'MQTT reconnect after resume failed')
    }
  }

  handleSystemSuspend(): void {
    if (!this.client || this.stopping) return
    log.info('System suspended; MQTT connection may pause')
  }
  private stopClient(): void {
    this.cancelPending('La connexion MQTT a été remplacée.')
    if (this.client) {
      this.stopping = true
      this.client.end(true)
      this.client = null
    }
  }

  private routeMessage(topic: string, raw: Buffer): void {
    this.lastMessageAt = Date.now()
    this.receivedMessages += 1
    if (this.routePhotoMessage(topic, raw)) return
    const match =
      /^nexus\/v1\/([A-Za-z0-9][A-Za-z0-9_-]{0,63})\/(telemetry|state|event|command\/ack|config\/state)$/.exec(
        topic
      )
    if (!match) return this.rejectMessage('Topic MQTT invalide.')
    const deviceId = match[1]
    const kind = match[2]
    if (!deviceId || !kind) return this.rejectMessage('Topic MQTT incomplet.')
    if (!this.messageGuard.allow(deviceId))
      return this.rejectMessage('Limite de 20 messages/s dépassée pour cet appareil.')

    try {
      const payload = this.messageGuard.parse(raw)
      switch (kind) {
        case 'telemetry': {
          const parsed = mqttPayloadSchemas.telemetry.parse(payload)
          const device = this.ensureDevice(deviceId)
          const receivedAt = Date.now()
          try {
            this.telemetry?.record(device.id, receivedAt, parsed.values)
          } catch (error) {
            log.error('Unable to persist telemetry history', { deviceId, error })
          }
          this.persistDeviceMessage(device, 'online', {
            telemetry: parsed.values,
            ...(parsed.meta ? { meta: parsed.meta } : {}),
            receivedAt,
            ...(parsed.seq !== undefined ? { seq: parsed.seq } : {})
          })
          this.emitTelemetry({ deviceId: device.id, values: parsed.values, receivedAt })
          break
        }
        case 'state': {
          const parsed = mqttPayloadSchemas.state.parse(payload)
          const device = this.ensureDevice(deviceId)
          this.updateDeviceMetadata(device, parsed)
          const previous = device.lastState ?? {}
          this.persistDeviceMessage(device, parsed.online ? 'online' : 'offline', {
            ...previous,
            ...parsed,
            receivedAt: Date.now()
          })
          break
        }
        case 'event': {
          const parsed = mqttPayloadSchemas.event.parse(payload)
          const device = this.ensureDevice(deviceId)
          const previous = device.lastState ?? {}
          this.persistDeviceMessage(device, 'online', {
            ...previous,
            lastEvent: parsed,
            receivedAt: Date.now()
          })
          break
        }
        case 'command/ack': {
          const ack = mqttPayloadSchemas.ack.parse(payload)
          const device = this.ensureDevice(deviceId)
          const previous = device.lastState ?? {}
          this.persistDeviceMessage(device, 'online', {
            ...previous,
            lastCommandAck: { id: ack.id, ok: ack.ok, ...(ack.error ? { error: ack.error } : {}) },
            receivedAt: Date.now()
          })
          const pending = this.pendingAcks.get(ack.id)
          if (pending?.deviceId === deviceId) {
            this.pendingAcks.delete(ack.id)
            pending.resolve(ack)
          }
          break
        }
        case 'config/state': {
          const parsed = mqttPayloadSchemas.configState.parse(payload)
          const device = this.ensureDevice(deviceId)
          const previous = device.lastState ?? {}
          this.persistDeviceMessage(device, 'online', {
            ...previous,
            configState: parsed,
            receivedAt: Date.now()
          })
          break
        }
      }
    } catch (error) {
      this.rejectMessage(error instanceof Error ? error.message : 'Payload MQTT invalide.')
    }
  }

  private routePhotoMessage(topic: string, raw: Buffer): boolean {
    const responseMatch = /^nexus\/v1\/([A-Za-z0-9][A-Za-z0-9_-]{0,63})\/photos\/response$/.exec(topic)
    const chunkMatch = /^nexus\/v1\/([A-Za-z0-9][A-Za-z0-9_-]{0,63})\/photos\/preview\/([0-9a-f-]{36})\/(\d{1,6})$/.exec(topic)
    if (!responseMatch && !chunkMatch) return false
    const deviceId = responseMatch?.[1] ?? chunkMatch?.[1]
    if (!deviceId || !this.devices.findByMqttClientId(deviceId)) {
      this.rejectMessage('Réponse photo d’un appareil non enregistré.')
      return true
    }
    if (raw.length > 1536) {
      this.rejectMessage('Bloc photo MQTT trop volumineux.')
      return true
    }
    if (responseMatch) {
      try {
        const payload: unknown = JSON.parse(raw.toString('utf8'))
        if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
          this.rejectMessage('Réponse photo invalide.')
          return true
        }
        const data = payload as Record<string, unknown>
        const id = data['id']
        if (typeof id !== 'string') {
          this.rejectMessage('Réponse photo sans identifiant.')
          return true
        }
        const pending = this.photoListeners.get(`${deviceId}:${id}`)
        pending?.listener({ kind: 'response', payload: data })
      } catch {
        this.rejectMessage('JSON photo MQTT invalide.')
      }
      return true
    }
    const id = chunkMatch?.[2]
    const index = Number(chunkMatch?.[3])
    if (id && Number.isSafeInteger(index)) this.photoListeners.get(`${deviceId}:${id}`)?.listener({ kind: 'chunk', index, bytes: raw })
    return true
  }

  private ensureDevice(mqttClientId: string): DeviceRecord {
    const existing = this.devices.findByMqttClientId(mqttClientId)
    if (existing) return existing
    const created = this.devices.ensureByMqttClientId(mqttClientId)
    log.info('MQTT device auto-registered', { mqttClientId })
    this.notifyDevice(created)
    return created
  }

  private updateDeviceMetadata(
    device: DeviceRecord,
    state: { ip?: string; mac?: string; model?: string; fw?: string }
  ): void {
    const patch: DeviceUpdateInput = {}
    if (state.ip && state.ip !== device.ip) patch.ip = state.ip
    if (state.mac && state.mac !== device.mac) patch.mac = state.mac
    if (state.model && state.model !== device.model) patch.model = state.model
    if (state.fw && state.fw !== device.firmware) patch.firmware = state.fw
    if (Object.keys(patch).length > 0) {
      this.devices.update(device.id, patch)
    }
  }

  private persistDeviceMessage(
    device: DeviceRecord,
    status: 'online' | 'offline',
    state: Record<string, unknown>
  ): void {
    this.devices.updateRuntimeState(device.mqttClientId, status, Date.now(), state)
    const updated = this.devices.findByMqttClientId(device.mqttClientId)
    if (updated) this.notifyDevice(updated)
  }

  private refreshPresence(): void {
    const now = Date.now()
    for (const device of this.devices.list()) {
      if (device.status === 'unknown' || device.lastSeenAt === null || device.status === 'offline')
        continue
      const age = now - device.lastSeenAt
      const next = age >= 120_000 ? 'offline' : age >= 30_000 ? 'stale' : 'online'
      if (next !== device.status) {
        this.devices.updateStatus(device.id, next)
        this.notifyDevice({ ...device, status: next, updatedAt: now })
        log.info('Device presence changed', { deviceId: device.mqttClientId, status: next })
      }
    }
  }

  private notifyDevice(device: DeviceRecord): void {
    for (const listener of this.deviceListeners) listener(device)
  }

  private emitTelemetry(sample: TelemetrySample): void {
    for (const listener of this.telemetryListeners) {
      try {
        listener(sample)
      } catch (error) {
        log.error('Telemetry listener failed', { deviceId: sample.deviceId, error })
      }
    }
  }

  private rejectMessage(message: string): void {
    this.rejectedMessages += 1
    if (this.rejectedMessages <= 3 || this.rejectedMessages % 100 === 0) {
      log.warn('MQTT message rejected', { message, count: this.rejectedMessages })
    }
  }

  private recordError(error: unknown, context: string): void {
    const message = error instanceof Error ? error.message : 'Erreur inconnue.'
    this.lastError = message.slice(0, 300)
    log.warn(context, { message: this.lastError })
    this.notifyStatus()
  }

  private setStatus(status: MqttStatus): void {
    this.status = status
    this.notifyStatus()
  }

  private notifyStatus(): void {
    const snapshot = this.getDiagnostics()
    for (const listener of this.statusListeners) listener(snapshot)
  }

  private cancelPending(message: string): void {
    for (const [id, pending] of this.pendingAcks) {
      this.pendingAcks.delete(id)
      pending.reject(new Error(message))
    }
  }
}
