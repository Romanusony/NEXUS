import { randomUUID } from 'node:crypto'
import type { DeviceUpdateInput } from '@shared/schemas/project'
import { DEVICE_STATUSES, type DeviceRecord, type DeviceStatus } from '@shared/types/project'
import type { NexusDatabase, SqlValue } from '../db/database'

interface DeviceRow {
  id: string
  project_id: string | null
  project_name: string | null
  name: string
  transport: string
  mqtt_client_id: string
  serial_port: string | null
  serial_baud: number | null
  ip: string | null
  mac: string | null
  model: string | null
  firmware: string | null
  status: string
  last_seen_at: number | null
  last_state_json: string | null
  created_at: number
  updated_at: number
}

export interface DeviceCreateData {
  projectId: string | null
  name: string
  transport: 'mqtt' | 'serial'
  mqttClientId: string
  serialPort: string | null
  serialBaud: number | null
  ip: string | null
  mac: string | null
  model: string | null
  firmware: string | null
}

function parseState(raw: string | null): Record<string, unknown> | null {
  if (!raw) {
    return null
  }
  try {
    const value = JSON.parse(raw)
    return value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : null
  } catch {
    return null
  }
}

function parseStatus(raw: string): DeviceStatus {
  return (DEVICE_STATUSES as readonly string[]).includes(raw) ? (raw as DeviceStatus) : 'unknown'
}

function mapDevice(row: DeviceRow): DeviceRecord {
  return {
    id: row.id,
    projectId: row.project_id,
    projectName: row.project_name,
    name: row.name,
    transport: row.transport === 'serial' ? 'serial' : 'mqtt',
    mqttClientId: row.mqtt_client_id,
    serialPort: row.serial_port,
    serialBaud: row.serial_baud,
    ip: row.ip,
    mac: row.mac,
    model: row.model,
    firmware: row.firmware,
    status: parseStatus(row.status),
    lastSeenAt: row.last_seen_at,
    lastState: parseState(row.last_state_json),
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

const SELECT_DEVICE = `
  SELECT
    d.id, d.project_id, p.name AS project_name, d.name, d.transport, d.mqtt_client_id,
    d.serial_port, d.serial_baud, d.ip, d.mac, d.model, d.firmware, d.status, d.last_seen_at,
    d.last_state_json, d.created_at, d.updated_at
  FROM devices d
  LEFT JOIN projects p ON p.id = d.project_id
`

export class DeviceRepository {
  constructor(private readonly db: NexusDatabase) {}

  list(): DeviceRecord[] {
    return this.db
      .all<DeviceRow>(`${SELECT_DEVICE} ORDER BY d.updated_at DESC, d.name ASC`)
      .map(mapDevice)
  }

  listByProject(projectId: string): DeviceRecord[] {
    return this.db
      .all<DeviceRow>(
        `${SELECT_DEVICE} WHERE d.project_id = ? ORDER BY d.updated_at DESC, d.name ASC`,
        projectId
      )
      .map(mapDevice)
  }

  get(id: string): DeviceRecord | null {
    const row = this.db.get<DeviceRow>(`${SELECT_DEVICE} WHERE d.id = ?`, id)
    return row ? mapDevice(row) : null
  }

  findByMqttClientId(mqttClientId: string, excludeId?: string): DeviceRecord | null {
    const row = excludeId
      ? this.db.get<DeviceRow>(
          `${SELECT_DEVICE} WHERE d.mqtt_client_id = ? AND d.id <> ?`,
          mqttClientId,
          excludeId
        )
      : this.db.get<DeviceRow>(`${SELECT_DEVICE} WHERE d.mqtt_client_id = ?`, mqttClientId)
    return row ? mapDevice(row) : null
  }

  /**
   * Retourne l'appareil correspondant au clientId MQTT, ou le crée sans projet.
   * Utilisé quand un ESP32 autorisé publie pour la première fois.
   */
  ensureByMqttClientId(mqttClientId: string): DeviceRecord {
    const existing = this.findByMqttClientId(mqttClientId)
    if (existing) {
      return existing
    }
    try {
      return this.create({
        projectId: null,
        name: mqttClientId,
        transport: 'mqtt',
        mqttClientId,
        serialPort: null,
        serialBaud: null,
        ip: null,
        mac: null,
        model: null,
        firmware: null
      })
    } catch (error) {
      const raced = this.findByMqttClientId(mqttClientId)
      if (raced) {
        return raced
      }
      throw error
    }
  }

  create(data: DeviceCreateData): DeviceRecord {
    const id = randomUUID()
    const now = Date.now()

    this.db.run(
      `INSERT INTO devices
         (id, project_id, name, transport, mqtt_client_id, serial_port, serial_baud,
          ip, mac, model, firmware, status, last_seen_at, last_state_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'unknown', NULL, NULL, ?, ?)`,
      id,
      data.projectId,
      data.name,
      data.transport,
      data.mqttClientId,
      data.serialPort,
      data.serialBaud,
      data.ip,
      data.mac,
      data.model,
      data.firmware,
      now,
      now
    )

    const created = this.get(id)
    if (!created) {
      throw new Error("L'appareil créé est introuvable.")
    }
    return created
  }

  update(id: string, patch: DeviceUpdateInput): DeviceRecord | null {
    const fields: string[] = []
    const params: SqlValue[] = []

    if (patch.name !== undefined) {
      fields.push('name = ?')
      params.push(patch.name)
    }
    if (patch.projectId !== undefined) {
      fields.push('project_id = ?')
      params.push(patch.projectId)
    }
    if (patch.transport !== undefined) {
      fields.push('transport = ?')
      params.push(patch.transport)
    }
    if (patch.mqttClientId !== undefined) {
      fields.push('mqtt_client_id = ?')
      params.push(patch.mqttClientId)
    }
    if (patch.serialPort !== undefined) {
      fields.push('serial_port = ?')
      params.push(patch.serialPort.trim() || null)
    }
    if (patch.serialBaud !== undefined) {
      fields.push('serial_baud = ?')
      params.push(patch.serialBaud)
    }
    if (patch.ip !== undefined) {
      fields.push('ip = ?')
      params.push(patch.ip.trim() || null)
    }
    if (patch.mac !== undefined) {
      fields.push('mac = ?')
      params.push(patch.mac.trim() || null)
    }
    if (patch.model !== undefined) {
      fields.push('model = ?')
      params.push(patch.model.trim() || null)
    }
    if (patch.firmware !== undefined) {
      fields.push('firmware = ?')
      params.push(patch.firmware.trim() || null)
    }

    if (fields.length > 0) {
      fields.push('updated_at = ?')
      params.push(Date.now(), id)
      this.db.run(`UPDATE devices SET ${fields.join(', ')} WHERE id = ?`, ...params)
    }

    return this.get(id)
  }

  delete(id: string): boolean {
    return this.db.run('DELETE FROM devices WHERE id = ?', id).changes > 0
  }

  updateRuntimeState(
    mqttClientId: string,
    status: DeviceStatus,
    lastSeenAt: number,
    state: Record<string, unknown>
  ): void {
    this.db.run(
      `UPDATE devices
       SET status = ?, last_seen_at = ?, last_state_json = ?, updated_at = ?
       WHERE mqtt_client_id = ?`,
      status,
      lastSeenAt,
      JSON.stringify(state),
      Date.now(),
      mqttClientId
    )
  }

  updateStatus(id: string, status: DeviceStatus): void {
    this.db.run(
      'UPDATE devices SET status = ?, updated_at = ? WHERE id = ?',
      status,
      Date.now(),
      id
    )
  }
}
