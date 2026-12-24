import { randomUUID } from 'node:crypto'
import type { SerialPort as SerialPortType } from 'serialport'
import { SerialPort } from 'serialport'
import { mqttPayloadSchemas } from '@shared/schemas/mqtt'
import type { DeviceRecord } from '@shared/types/project'
import type { DeviceUpdateInput } from '@shared/schemas/project'
import { log } from '../core/logger'
import type { DeviceRepository } from '../repositories/device-repository'
import type { TelemetryRepository } from '../repositories/telemetry-repository'
import { MqttMessageGuard } from './mqtt-message-guard'
import type { TelemetrySample } from './alert-service'

type AckPayload = ReturnType<typeof mqttPayloadSchemas.ack.parse>

interface PendingAck {
  deviceId: string
  resolve: (ack: AckPayload) => void
  reject: (error: Error) => void
}

interface PortEntry {
  deviceId: string
  port: SerialPortType
  buffer: string
}

export interface SerialPortInfo {
  path: string
  manufacturer: string | null
  serialNumber: string | null
  productId: string | null
  vendorId: string | null
}

export class SerialManager {
  private syncing: Promise<void> = Promise.resolve()
  private stopped = false
  private readonly paused = new Set<string>()
  onLine?: (id: string, line: string) => void
  onClosed?: (id: string) => void
  reserved?: (port: string) => boolean
  private readonly ports = new Map<string, PortEntry>()
  private readonly pendingAcks = new Map<string, PendingAck>()
  private readonly deviceListeners = new Set<(device: DeviceRecord) => void>()
  private readonly telemetryListeners = new Set<(sample: TelemetrySample) => void>()
  private readonly guard = new MqttMessageGuard()
  private scanTimer: ReturnType<typeof setInterval> | null = null

  constructor(
    private readonly devices: DeviceRepository,
    private readonly telemetry: TelemetryRepository | null = null
  ) {}

  start(): void {
    this.stopped = false
    void this.syncPorts()
    this.scanTimer ??= setInterval(() => void this.syncPorts(), 3000)
  }

  async stop(): Promise<void> {
    if (this.scanTimer) clearInterval(this.scanTimer)
    this.scanTimer = null
    this.stopped = true
    await this.syncing
    for (const [id] of this.ports) await this.closePort(id)
  }

  onDeviceUpdate(listener: (device: DeviceRecord) => void): () => void {
    this.deviceListeners.add(listener)
    return () => this.deviceListeners.delete(listener)
  }

  onTelemetry(listener: (sample: TelemetrySample) => void): () => void {
    this.telemetryListeners.add(listener)
    return () => this.telemetryListeners.delete(listener)
  }

  async listPorts(): Promise<SerialPortInfo[]> {
    try {
      const ports = await SerialPort.list()
      return ports.map((port) => ({
        path: port.path,
        manufacturer: port.manufacturer ?? null,
        serialNumber: port.serialNumber ?? null,
        productId: port.productId ?? null,
        vendorId: port.vendorId ?? null
      }))
    } catch (error) {
      log.warn('Unable to list serial ports', error)
      return []
    }
  }

  syncPorts(): Promise<void> {
    this.syncing = this.syncing
      .then(() => this.reconcile())
      .catch((e) => log.error('Erreur de synchronisation série', e))
    return this.syncing
  }
  async setPaused(path: string, pause: boolean) {
    if (pause) this.paused.add(path)
    else this.paused.delete(path)
    await this.syncPorts()
  }
  async raw(path: string, value: string) {
    const entry = [...this.ports.values()].find((e) => e.port.path === path)
    if (!entry?.port.isOpen) throw Error('Port de projet fermé.')
    await this.write(entry.port, value + '\n')
  }
  private async reconcile() {
    if (this.stopped) return
    const wanted = this.devices
      .list()
      .filter(
        (d) =>
          d.transport === 'serial' &&
          d.serialPort &&
          !this.paused.has(d.serialPort) &&
          !this.reserved?.(d.serialPort)
      )
    const wantedIds = new Set(wanted.map((d) => d.id))
    for (const [id] of this.ports) {
      if (!wantedIds.has(id)) await this.closePort(id)
    }
    for (const device of wanted) {
      const existing = this.ports.get(device.id)
      const baud = device.serialBaud ?? 115200
      if (existing && existing.port.path === device.serialPort && existing.port.baudRate === baud)
        continue
      if (existing) await this.closePort(device.id)
      await this.openPort(device, baud)
    }
  }

  async sendCommand(
    device: DeviceRecord,
    command: string,
    args: Record<string, unknown>,
    id = randomUUID()
  ): Promise<AckPayload> {
    const entry = this.ports.get(device.id)
    if (!entry?.port.isOpen) throw new Error("L'appareil USB n'est pas connecte.")
    const payload =
      JSON.stringify({
        type: 'command',
        schema: 1,
        id,
        cmd: command,
        command,
        args,
        ts: Date.now()
      }) + '\n'
    const ackPromise = new Promise<AckPayload>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pendingAcks.delete(id)
        reject(new Error('Aucun acquittement recu apres 5 secondes.'))
      }, 5000)
      this.pendingAcks.set(id, {
        deviceId: device.mqttClientId,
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
      await this.write(entry.port, payload)
    } catch (e) {
      this.pendingAcks.get(id)?.reject(e as Error)
      this.pendingAcks.delete(id)
    }
    return ackPromise
  }

  async publishConfig(
    device: DeviceRecord,
    revision: number,
    settings: Record<string, unknown>
  ): Promise<void> {
    const entry = this.ports.get(device.id)
    if (!entry?.port.isOpen) throw new Error("L'appareil USB n'est pas connecte.")
    const payload =
      JSON.stringify({ type: 'config', schema: 1, revision, settings, ts: Date.now() }) + '\n'
    await this.write(entry.port, payload)
  }

  private async openPort(device: DeviceRecord, baudRate: number): Promise<void> {
    if (!device.serialPort) return
    try {
      const port = new SerialPort({ path: device.serialPort, baudRate, autoOpen: false })
      const entry: PortEntry = { deviceId: device.id, port, buffer: '' }
      port.on('data', (data: Buffer) => this.onData(entry, device.mqttClientId, data))
      port.on('error', (error) => {
        log.warn('Serial port error', { path: device.serialPort, message: error.message })
        this.markOffline(device.mqttClientId, 'serial-error')
      })
      port.on('close', () => {
        this.onClosed?.(port.path)
        if (this.ports.get(device.id) === entry) this.ports.delete(device.id)
        this.markOffline(device.mqttClientId, 'serial-closed')
      })
      await new Promise<void>((resolve, reject) =>
        port.open((err) => (err ? reject(err) : resolve()))
      )
      this.ports.set(device.id, entry)
      this.markOnline(device.mqttClientId, { reason: 'serial-open' })
      log.info('Serial device connected', {
        deviceId: device.mqttClientId,
        path: device.serialPort,
        baudRate
      })
    } catch (error) {
      log.warn('Unable to open serial port', { path: device.serialPort, error })
      this.onLine?.(device.serialPort, '! ' + String(error))
      this.markOffline(device.mqttClientId, 'serial-open-failed')
    }
  }

  private async closePort(deviceRowId: string): Promise<void> {
    const entry = this.ports.get(deviceRowId)
    if (!entry) return
    this.ports.delete(deviceRowId)
    await new Promise<void>((resolve) => {
      if (!entry.port.isOpen) return resolve()
      entry.port.close(() => resolve())
    })
  }

  private async write(port: SerialPortType, data: string): Promise<void> {
    this.onLine?.(port.path, '→ ' + data.trim())
    await new Promise<void>((resolve, reject) =>
      port.write(data, (err) => (err ? reject(err) : resolve()))
    )
    await new Promise<void>((resolve, reject) =>
      port.drain((err) => (err ? reject(err) : resolve()))
    )
  }

  private onData(entry: PortEntry, mqttClientId: string, data: Buffer): void {
    entry.buffer += data.toString('utf8')
    let index = entry.buffer.indexOf('\n')
    while (index >= 0) {
      const line = entry.buffer.slice(0, index).replace(/\r$/, '').trim()
      entry.buffer = entry.buffer.slice(index + 1)
      if (line) {
        this.onLine?.(entry.port.path, '← ' + line.slice(0, 4096))
        if (line.startsWith('{') && !/"type"\s*:\s*"gpio"/.test(line))
          this.handleLine(mqttClientId, line)
      }
      index = entry.buffer.indexOf('\n')
    }
    if (entry.buffer.length > 128 * 1024) entry.buffer = ''
  }

  private handleLine(mqttClientId: string, line: string): void {
    if (!this.guard.allow(mqttClientId)) return
    let payload: Record<string, unknown>
    try {
      payload = this.guard.parse(Buffer.from(line, 'utf8'))
    } catch (error) {
      log.warn('Serial message rejected', { mqttClientId, error })
      return
    }

    const type = typeof payload.type === 'string' ? payload.type : null
    const device = this.devices.findByMqttClientId(mqttClientId)
    if (!device) return

    try {
      if (type === 'telemetry' || payload.values) {
        const parsed = mqttPayloadSchemas.telemetry.parse({ schema: 1, ...payload })
        const receivedAt = Date.now()
        try {
          this.telemetry?.record(device.id, receivedAt, parsed.values)
        } catch (error) {
          log.error('Unable to persist serial telemetry', { mqttClientId, error })
        }
        this.persist(device, 'online', {
          telemetry: parsed.values,
          ...(parsed.meta ? { meta: parsed.meta } : {}),
          receivedAt,
          ...(parsed.seq !== undefined ? { seq: parsed.seq } : {})
        })
        this.emitTelemetry({ deviceId: device.id, values: parsed.values, receivedAt })
        return
      }
      if (type === 'state' || ('online' in payload && type !== 'event')) {
        const parsed = mqttPayloadSchemas.state.parse({ schema: 1, ...payload })
        this.updateDeviceMetadata(device, parsed)
        const previous = device.lastState ?? {}
        this.persist(device, parsed.online ? 'online' : 'offline', {
          ...previous,
          ...parsed,
          receivedAt: Date.now()
        })
        return
      }
      if (type === 'event') {
        const parsed = mqttPayloadSchemas.event.parse({ schema: 1, ...payload })
        const previous = device.lastState ?? {}
        this.persist(device, 'online', { ...previous, lastEvent: parsed, receivedAt: Date.now() })
        return
      }
      if (type === 'ack' || type === 'command_ack' || ('id' in payload && 'ok' in payload)) {
        const ack = mqttPayloadSchemas.ack.parse({ schema: 1, ...payload })
        const previous = device.lastState ?? {}
        this.persist(device, 'online', {
          ...previous,
          lastCommandAck: { id: ack.id, ok: ack.ok, ...(ack.error ? { error: ack.error } : {}) },
          receivedAt: Date.now()
        })
        const pending = this.pendingAcks.get(ack.id)
        if (pending?.deviceId === mqttClientId) {
          this.pendingAcks.delete(ack.id)
          pending.resolve(ack)
        }
        return
      }
      if (
        type === 'config_state' ||
        type === 'configState' ||
        ('revision' in payload && 'applied' in payload)
      ) {
        const parsed = mqttPayloadSchemas.configState.parse({ schema: 1, ...payload })
        const previous = device.lastState ?? {}
        this.persist(device, 'online', { ...previous, configState: parsed, receivedAt: Date.now() })
        return
      }
      if (type === 'hello') {
        const patch: DeviceUpdateInput = {}
        if (typeof payload.model === 'string') patch.model = payload.model
        if (typeof payload.fw === 'string') patch.firmware = payload.fw
        if (typeof payload.ip === 'string') patch.ip = payload.ip
        if (typeof payload.mac === 'string') patch.mac = payload.mac
        if (Object.keys(patch).length) this.devices.update(device.id, patch)
        const previous = this.devices.get(device.id)?.lastState ?? device.lastState ?? {}
        const capabilities =
          payload.capabilities && typeof payload.capabilities === 'object'
            ? { capabilities: payload.capabilities }
            : {}
        this.persist(this.devices.get(device.id) ?? device, 'online', {
          ...previous,
          ...capabilities,
          receivedAt: Date.now(),
          reason: 'hello'
        })
        return
      }
    } catch (error) {
      log.warn('Serial payload invalid', { mqttClientId, type, error })
    }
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
    if (Object.keys(patch).length > 0) this.devices.update(device.id, patch)
  }

  private persist(
    device: DeviceRecord,
    status: 'online' | 'offline',
    state: Record<string, unknown>
  ): void {
    this.devices.updateRuntimeState(device.mqttClientId, status, Date.now(), state)
    const updated = this.devices.findByMqttClientId(device.mqttClientId)
    if (updated) for (const listener of this.deviceListeners) listener(updated)
  }

  private emitTelemetry(sample: TelemetrySample): void {
    for (const listener of this.telemetryListeners) {
      try {
        listener(sample)
      } catch (error) {
        log.error('Serial telemetry listener failed', { deviceId: sample.deviceId, error })
      }
    }
  }

  private markOffline(mqttClientId: string, reason: string): void {
    const device = this.devices.findByMqttClientId(mqttClientId)
    if (!device) return
    this.persist(device, 'offline', { ...(device.lastState ?? {}), reason, receivedAt: Date.now() })
  }

  private markOnline(mqttClientId: string, extra: Record<string, unknown>): void {
    const device = this.devices.findByMqttClientId(mqttClientId)
    if (!device) return
    this.persist(device, 'online', {
      ...(device.lastState ?? {}),
      ...extra,
      receivedAt: Date.now()
    })
  }
}
