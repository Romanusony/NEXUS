import type { DeviceCreateInput, DeviceUpdateInput } from '@shared/schemas/project'
import type { DeviceRecord } from '@shared/types/project'
import { AppError } from '../core/errors'
import type { DeviceRepository } from '../repositories/device-repository'
import type { ProjectRepository } from '../repositories/project-repository'

function optional(value: string | undefined): string | null {
  if (value === undefined) {
    return null
  }
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : null
}

export interface DeviceCreateOptions {
  /**
   * Utilisé par l'import d'un projet : le bundle peut contenir des identifiants
   * MQTT déjà présents localement. L'import leur ajoute un suffixe pour rester
   * unique plutôt que d'échouer au milieu d'une transaction.
   */
  allowDuplicateClientId?: boolean
}

export class DeviceService {
  constructor(
    private readonly devices: DeviceRepository,
    private readonly projects: ProjectRepository
  ) {}

  list(): DeviceRecord[] {
    return this.devices.list()
  }

  get(id: string): DeviceRecord {
    const device = this.devices.get(id)
    if (!device) {
      throw new AppError('NOT_FOUND', 'Appareil introuvable.')
    }
    return device
  }

  getByMqttClientId(mqttClientId: string): DeviceRecord | null {
    return this.devices.findByMqttClientId(mqttClientId)
  }

  private checkPort(port: string, id?: string) {
    if (!/^COM[1-9]\d{0,3}$/i.test(port))
      throw new AppError('VALIDATION_ERROR', 'Port COM invalide.')
    if (
      this.devices
        .list()
        .some(
          (d) =>
            d.id !== id &&
            d.transport === 'serial' &&
            d.serialPort?.toUpperCase() === port.toUpperCase()
        )
    )
      throw new AppError('CONFLICT', 'Port déjà attribué à un appareil.')
  }
  create(input: DeviceCreateInput, options: DeviceCreateOptions = {}): DeviceRecord {
    if (input.projectId !== null && !this.projects.get(input.projectId)) {
      throw new AppError('NOT_FOUND', 'Le projet selectionne est introuvable.')
    }

    const existing = this.devices.findByMqttClientId(input.mqttClientId)
    if (existing) {
      if (!options.allowDuplicateClientId) {
        throw new AppError(
          'CONFLICT',
          `L'identifiant appareil "${input.mqttClientId}" est deja utilise par "${existing.name}".`
        )
      }
      const suffix = Math.random().toString(36).slice(2, 6)
      input = {
        ...input,
        mqttClientId: `${input.mqttClientId}-${suffix}`.slice(0, 64)
      }
    }

    if (input.transport === 'serial' && !input.serialPort.trim()) {
      throw new AppError('VALIDATION_ERROR', 'Selectionne un port serie pour un appareil USB.')
    }

    if (input.transport === 'serial') this.checkPort(input.serialPort.trim())
    return this.devices.create({
      projectId: input.projectId,
      name: input.name,
      transport: input.transport,
      mqttClientId: input.mqttClientId,
      serialPort: input.transport === 'serial' ? optional(input.serialPort.toUpperCase()) : null,
      serialBaud: input.transport === 'serial' ? input.serialBaud : null,
      ip: optional(input.ip),
      mac: optional(input.mac),
      model: optional(input.model),
      firmware: optional(input.firmware)
    })
  }

  update(id: string, patch: DeviceUpdateInput): DeviceRecord {
    const current = this.devices.get(id)
    if (!current) {
      throw new AppError('NOT_FOUND', 'Appareil introuvable.')
    }

    if (patch.projectId !== undefined && patch.projectId !== null) {
      if (!this.projects.get(patch.projectId)) {
        throw new AppError('NOT_FOUND', 'Le projet selectionne est introuvable.')
      }
    }

    if (patch.mqttClientId !== undefined) {
      const existing = this.devices.findByMqttClientId(patch.mqttClientId, id)
      if (existing) {
        throw new AppError(
          'CONFLICT',
          `L'identifiant appareil "${patch.mqttClientId}" est deja utilise par "${existing.name}".`
        )
      }
    }

    const nextTransport = patch.transport ?? current.transport
    const nextSerialPort =
      patch.serialPort !== undefined ? optional(patch.serialPort) : current.serialPort
    if (nextTransport === 'serial' && !nextSerialPort) {
      throw new AppError('VALIDATION_ERROR', 'Selectionne un port serie pour un appareil USB.')
    }

    if (nextTransport === 'serial' && nextSerialPort) this.checkPort(nextSerialPort, id)
    const normalized: DeviceUpdateInput = {
      ...patch,
      serialPort:
        patch.serialPort !== undefined
          ? (optional(patch.serialPort.toUpperCase()) ?? '')
          : undefined,
      ip: patch.ip !== undefined ? (optional(patch.ip) ?? '') : undefined,
      mac: patch.mac !== undefined ? (optional(patch.mac) ?? '') : undefined,
      model: patch.model !== undefined ? (optional(patch.model) ?? '') : undefined,
      firmware: patch.firmware !== undefined ? (optional(patch.firmware) ?? '') : undefined
    }

    const updated = this.devices.update(id, normalized)
    if (!updated) {
      throw new AppError('NOT_FOUND', 'Appareil introuvable.')
    }
    return updated
  }

  delete(id: string): { deleted: boolean } {
    const deleted = this.devices.delete(id)
    if (!deleted) {
      throw new AppError('NOT_FOUND', 'Appareil introuvable.')
    }
    return { deleted }
  }
}
