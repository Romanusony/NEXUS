import type { ProjectIcon } from '../schemas/project-type'

export const DEVICE_STATUSES = ['unknown', 'online', 'stale', 'offline', 'error'] as const

export type DeviceStatus = (typeof DEVICE_STATUSES)[number]

export interface ProjectRecord {
  id: string
  typeId: string
  name: string
  description: string
  icon: ProjectIcon
  config: Record<string, unknown>
  createdAt: number
  updatedAt: number
  archivedAt: number | null
  deviceCount: number
}

export type DeviceTransport = 'mqtt' | 'serial'

export interface DeviceRecord {
  id: string
  projectId: string | null
  projectName: string | null
  name: string
  transport: DeviceTransport
  mqttClientId: string
  serialPort: string | null
  serialBaud: number | null
  ip: string | null
  mac: string | null
  model: string | null
  firmware: string | null
  status: DeviceStatus
  lastSeenAt: number | null
  lastState: Record<string, unknown> | null
  createdAt: number
  updatedAt: number
}

export interface ProjectDetail {
  project: ProjectRecord
  devices: DeviceRecord[]
}

export interface ProjectExportResult {
  exported: boolean
  path: string | null
}

export interface ProjectImportResult {
  imported: boolean
  project: ProjectRecord | null
}

export interface ProjectTypeExportResult {
  exported: boolean
  path: string | null
}

export interface ProjectTypeImportResult {
  imported: boolean
  type: import('../schemas/project-type').ProjectTypeDefinition | null
}
