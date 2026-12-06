import { randomUUID } from 'node:crypto'
import type { MqttCommandInput } from '@shared/schemas/mqtt'
import { AppError } from '../core/errors'
import type { ProjectRepository } from '../repositories/project-repository'
import type { ProjectTypeRepository } from '../repositories/project-type-repository'
import type { DeviceService } from './device-service'
import type { MqttManager } from './mqtt-manager'
import type { SerialManager } from './serial-manager'
import type { NexusDatabase } from '../db/database'
import { deviceCapabilitiesSchema } from '@shared/schemas/mqtt'

export class MqttCommandService {
  constructor(
    private readonly mqtt: MqttManager,
    private readonly devices: DeviceService,
    private readonly projects: ProjectRepository,
    private readonly types: ProjectTypeRepository,
    private readonly db: NexusDatabase,
    private readonly serial: SerialManager | null = null
  ) {}

  async send(input: MqttCommandInput): Promise<Awaited<ReturnType<MqttManager['sendCommand']>>> {
    const device = this.devices.getByMqttClientId(input.deviceId)
    if (!device) throw new AppError('NOT_FOUND', 'Appareil introuvable.')
    const announced = deviceCapabilitiesSchema.safeParse(device.lastState?.capabilities)
    const command = announced.success
      ? announced.data.commands?.find((item) => item.key === input.command)
      : (() => {
          if (!device.projectId) return undefined
          const project = this.projects.get(device.projectId)
          const definition = project ? this.types.get(project.typeId) : null
          return definition?.commands.find((item) => item.key === input.command)
        })()
    if (!command)
      throw new AppError(
        'VALIDATION_ERROR',
        'Cette commande n’est pas annoncée par l’appareil.'
      )

    const entries = Object.entries(input.args)
    if (entries.length > 20)
      throw new AppError('VALIDATION_ERROR', 'La commande contient trop de paramètres.')
    if (
      command.kind === 'number' &&
      (typeof input.args['value'] !== 'number' || !Number.isFinite(input.args['value']))
    ) {
      throw new AppError(
        'VALIDATION_ERROR',
        'Cette commande attend un nombre dans le champ « value ».'
      )
    }
    if (command.kind === 'boolean' && typeof input.args['value'] !== 'boolean') {
      throw new AppError(
        'VALIDATION_ERROR',
        'Cette commande attend true ou false dans le champ « value ».'
      )
    }

    const id = randomUUID()
    const createdAt = Date.now()
    this.db.run(
      `INSERT INTO command_log (id, device_id, command, status, created_at)
       VALUES (?, ?, ?, 'pending', ?)`,
      id,
      device.id,
      input.command,
      createdAt
    )
    try {
      const ack = device.transport === 'serial'
        ? await (this.serial
            ? this.serial.sendCommand(device, input.command, input.args, id)
            : Promise.reject(new Error("Le transport USB n'est pas disponible.")))
        : await this.mqtt.sendCommand(device.mqttClientId, input.command, input.args, id)
      this.db.run(
        `UPDATE command_log SET status = ?, completed_at = ? WHERE id = ?`,
        ack.ok ? 'succeeded' : 'failed',
        Date.now(),
        id
      )
      return ack
    } catch (error) {
      this.db.run(
        `UPDATE command_log SET status = 'failed', completed_at = ? WHERE id = ?`,
        Date.now(),
        id
      )
      throw new AppError(
        'MQTT_COMMAND_FAILED',
        error instanceof Error ? error.message : 'La commande MQTT a échoué.'
      )
    }
  }
}
