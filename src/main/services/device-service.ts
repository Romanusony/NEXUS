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

  create(input: DeviceCreateInput, options: DeviceCreateOptions = {}): DeviceRecord {
    if (input.projectId !== null && !this.projects.get(input.projectId)) {
      throw new AppError('NOT_FOUND', 'Le projet sélectionné est introuvable.')
    }

    const existing = this.devices.findByMqttClientId(input.mqttClientId)
    if (existing) {
      if (!options.allowDuplicateClientId) {
        throw new AppError(
          'CONFLICT',
          `L'identifiant MQTT « ${input.mqttClientId} » est déjà utilisé par « ${existing.name} ».`
        )
      }
      // Unicité garantie par la base : on suffixe l'identifiant importé.
      const suffix = Math.random().toString(36).slice(2, 6)
      input = {
        ...input,
        mqttClientId: `${input.mqttClientId}-${suffix}`.slice(0, 64)
      }
    }

    return this.devices.create({
      projectId: input.projectId,
      name: input.name,
      mqttClientId: input.mqttClientId,
      ip: optional(input.ip),
      mac: optional(input.mac),
      model: optional(input.model),
      firmware: optional(input.firmware)
    })
  }

  update(id: string, patch: DeviceUpdateInput): DeviceRecord {
    if (!this.devices.get(id)) {
      throw new AppError('NOT_FOUND', 'Appareil introuvable.')
    }

    if (patch.projectId !== undefined && patch.projectId !== null) {
      if (!this.projects.get(patch.projectId)) {
        throw new AppError('NOT_FOUND', 'Le projet sélectionné est introuvable.')
      }
    }

    if (patch.mqttClientId !== undefined) {
      const existing = this.devices.findByMqttClientId(patch.mqttClientId, id)
      if (existing) {
        throw new AppError(
          'CONFLICT',
          `L'identifiant MQTT « ${patch.mqttClientId} » est déjà utilisé par « ${existing.name} ».`
        )
      }
    }

    const normalized: DeviceUpdateInput = {
      ...patch,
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
