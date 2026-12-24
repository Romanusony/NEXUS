import type { Settings, SettingsPatch } from '../schemas/settings'
import type {
  DeviceCreateInput,
  DeviceUpdateInput,
  ProjectCreateInput,
  ProjectUpdateInput
} from '../schemas/project'
import type { ProjectTypeDefinition } from '../schemas/project-type'
import type {
  DeviceRecord,
  ProjectDetail,
  ProjectExportResult,
  ProjectImportResult,
  ProjectRecord,
  ProjectTypeExportResult,
  ProjectTypeImportResult
} from './project'
import type { DashboardRecord } from './dashboard'
import type { DashboardCreateInput, DashboardUpdateInput } from '../schemas/dashboard'
import type { FloatingWidgetUpdateInput } from '../schemas/floating-widget'
import type { FloatingWidgetRecord } from './floating-widget'
import type {
  AlertEvent,
  AlertNotification,
  AlertNotificationRecord,
  AlertRule,
  RuleExecutionRecord
} from './alert'
import type {
  AlertEventsQueryInput,
  AlertRuleCreateInput,
  AlertRuleUpdateInput
} from '../schemas/alert'
import type { ReminderInput, ReminderPatch, ReminderRecord } from '../schemas/reminder'

export type ResolvedTheme = 'dark' | 'light'

export interface ResultOk<T> {
  ok: true
  data: T
}

export interface ResultError {
  ok: false
  error: {
    code: string
    message: string
  }
}

export type Result<T> = ResultOk<T> | ResultError

export interface AppInfo {
  name: string
  version: string
  platform: string
  arch: string
  isPackaged: boolean
  userDataPath: string
  versions: {
    electron: string
    chrome: string
    node: string
    v8: string
  }
}

export interface AppUpdateInfo {
  version: string
  currentVersion: string
  notes: string[]
  releaseUrl: string
  assetSize: number
}

export interface AppUpdateProgress {
  percent: number | null
  transferred: number
  total: number | null
}

export interface DiagnosticsProcess {
  pid: number
  type: string
  cpuPercent: number
  workingSetBytes: number
  privateBytes: number
}

export interface DiagnosticsInfo {
  timestamp: number
  uptimeSeconds: number
  cpuPercent: number
  memory: {
    workingSetBytes: number
    privateBytes: number
    sharedBytes: number
  }
  processes: DiagnosticsProcess[]
  databasePath: string
  databaseSizeBytes: number
  mqttStatus:
    'not-configured' | 'disconnected' | 'connecting' | 'connected' | 'reconnecting' | 'error'
  mqtt: MqttDiagnostics
}

export interface MqttDiagnostics {
  status: DiagnosticsInfo['mqttStatus']
  brokerUrl: string | null
  brokerInstalled: boolean
  brokerManaged: boolean
  receivedMessages: number
  rejectedMessages: number
  lastMessageAt: number | null
  lastError: string | null
  subscriptions: string[]
}

export interface SerialPortInfo {
  path: string
  manufacturer: string | null
  serialNumber: string | null
  productId: string | null
  vendorId: string | null
}

export interface MqttConnectionSettings {
  brokerUrl: string
  username: string
  configured: boolean
}

export interface MqttConnectionInput extends Omit<MqttConnectionSettings, 'configured'> {
  password: string
}

export interface MqttCommandAck {
  schema: 1
  id: string
  ok: boolean
  result?: Record<string, unknown> | null
  error?: string | null
  ts?: number
}

export interface MqttDeviceAccess {
  username: string
  password: string
  host: string
  port: number
}

export interface MqttDeviceConfig {
  revision: number
  settings: Record<string, string | number | boolean>
  appliedRevision: number | null
  inSync: boolean
}

export interface DiscoveryCandidate {
  mqttClientId: string
  name: string
  type: string
  model: string | null
  firmware: string | null
  ip: string | null
  port: number
}

export interface DiscoveryState {
  candidates: DiscoveryCandidate[]
  error: string | null
}

export interface TelemetryPoint {
  metricKey: string
  recordedAt: number
  value: number
}

export interface DevicePhoto {
  name: string
  size: number
}

export interface WledStatusInfo {
  online: boolean
  host: string
  name: string | null
  version: string | null
  on: boolean | null
  brightness: number | null
  ledCount: number | null
  mac: string | null
  presetCount: number | null
  error: string | null
}

import type { Link, LinkRequest } from '../schemas/links'
import type { Action, Responses } from '../actions'
export interface NexusApi {
  studio: <A extends Action>(q: A) => Promise<Result<Responses[A['op']]>>
  scope: (q: {
    id: string
    after: number
  }) => Promise<Result<{ rows: import('../studio').Row[]; pins: import('../studio').Pin[] }>>
  links: {
    request: (request: LinkRequest) => Promise<Result<Link[]>>
    listen: (callback: (links: Link[]) => void) => () => void
  }
  wled: {
    setState: (input: {
      host: string
      on?: boolean
      brightness?: number
      color?: string
    }) => Promise<Result<{ ok: boolean }>>
    getPresets: (input: {
      host: string
    }) => Promise<Result<{ presets: Array<{ id: number; name: string }> }>>
    applyPreset: (input: { host: string; presetId: number }) => Promise<Result<{ ok: boolean }>>
    discover: (
      mdnsOnly?: boolean
    ) => Promise<Result<Array<{ host: string; name: string; version: string | null }>>>
    getStatus: (input: { host: string }) => Promise<Result<WledStatusInfo>>
  }
  widgets: {
    list: () => Promise<Result<FloatingWidgetRecord[]>>
    get: (id: string) => Promise<Result<FloatingWidgetRecord>>
    open: (dashboardId: string, widgetId: string) => Promise<Result<FloatingWidgetRecord>>
    update: (
      id: string,
      patch: FloatingWidgetUpdateInput['patch']
    ) => Promise<Result<FloatingWidgetRecord>>
    close: (id: string) => Promise<Result<{ deleted: boolean }>>
    edit: (id: string) => Promise<Result<{ opened: boolean }>>
  }
  backup: {
    export: () => Promise<Result<{ canceled: boolean; path?: string }>>
    restore: () => Promise<Result<{ canceled: boolean; restarting?: boolean }>>
    exportApp: () => Promise<Result<{ canceled: boolean; path?: string }>>
    importApp: () => Promise<Result<{ canceled: boolean; path?: string }>>
  }
  app: {
    getInfo: () => Promise<Result<AppInfo>>
    showMain: () => Promise<Result<{ shown: boolean }>>
    rendererReady: () => Promise<Result<{ ready: boolean }>>
    checkForUpdate: () => Promise<Result<{ update: AppUpdateInfo | null }>>
    downloadUpdate: () => Promise<Result<{ started: boolean }>>
    onUpdateProgress: (listener: (progress: AppUpdateProgress) => void) => () => void
  }
  clipboard: {
    writeText: (text: string) => Promise<Result<null>>
  }
  wifi: {
    scan: () => Promise<
      Result<Array<{ ssid: string; signal: number | null; security: string | null }>>
    >
  }
  settings: {
    get: () => Promise<Result<Settings>>
    update: (patch: SettingsPatch) => Promise<Result<Settings>>
    testNtfy: () => Promise<Result<{ ok: boolean }>>
  }
  diagnostics: {
    get: () => Promise<Result<DiagnosticsInfo>>
  }
  mqtt: {
    getSettings: () => Promise<Result<MqttConnectionSettings>>
    configure: (settings: MqttConnectionInput) => Promise<Result<MqttDiagnostics>>
    disconnect: () => Promise<Result<MqttDiagnostics>>
    getStatus: () => Promise<Result<MqttDiagnostics>>
    sendCommand: (input: {
      deviceId: string
      command: string
      args?: Record<string, unknown>
    }) => Promise<Result<MqttCommandAck>>
    onDeviceUpdate: (listener: (device: DeviceRecord) => void) => () => void
    getDeviceAccess: () => Promise<Result<MqttDeviceAccess>>
    getDeviceConfig: (deviceId: string) => Promise<Result<MqttDeviceConfig>>
    setDeviceConfig: (input: {
      deviceId: string
      settings: Record<string, string | number | boolean>
    }) => Promise<Result<MqttDeviceConfig>>
  }
  discovery: {
    getCandidates: () => Promise<Result<DiscoveryState>>
    onCandidates: (listener: (state: DiscoveryState) => void) => () => void
  }
  history: {
    getDevice: (deviceId: string, hours: 6 | 24 | 168) => Promise<Result<TelemetryPoint[]>>
    exportCsv: (deviceId: string) => Promise<Result<{ canceled: boolean; path?: string }>>
  }
  photos: {
    list: (deviceId: string) => Promise<Result<DevicePhoto[]>>
    preview: (deviceId: string, name: string) => Promise<Result<{ mime: string; base64: string }>>
    upload: (deviceId: string, jpegBase64: string) => Promise<Result<{ name: string }>>
    delete: (deviceId: string, name: string) => Promise<Result<{ deleted: boolean }>>
  }
  projects: {
    types: () => Promise<Result<ProjectTypeDefinition[]>>
    createType: (input: ProjectTypeDefinition) => Promise<Result<ProjectTypeDefinition>>
    updateType: (id: string, input: ProjectTypeDefinition) => Promise<Result<ProjectTypeDefinition>>
    removeType: (id: string) => Promise<Result<{ deleted: boolean }>>
    duplicateType: (id: string) => Promise<Result<ProjectTypeDefinition>>
    exportType: (id: string) => Promise<Result<ProjectTypeExportResult>>
    importType: () => Promise<Result<ProjectTypeImportResult>>
    list: () => Promise<Result<ProjectRecord[]>>
    get: (id: string) => Promise<Result<ProjectDetail>>
    create: (input: ProjectCreateInput) => Promise<Result<ProjectRecord>>
    update: (id: string, patch: ProjectUpdateInput) => Promise<Result<ProjectRecord>>
    remove: (id: string) => Promise<Result<{ deleted: boolean }>>
    exportProject: (id: string) => Promise<Result<ProjectExportResult>>
    importProject: () => Promise<Result<ProjectImportResult>>
  }
  dashboards: {
    list: () => Promise<Result<DashboardRecord[]>>
    get: (id: string) => Promise<Result<DashboardRecord>>
    create: (input: DashboardCreateInput) => Promise<Result<DashboardRecord>>
    update: (id: string, patch: DashboardUpdateInput) => Promise<Result<DashboardRecord>>
    remove: (id: string) => Promise<Result<{ deleted: boolean }>>
    onActivateWidget: (
      listener: (target: { dashboardId: string; widgetId: string; mode?: 'edit' }) => void
    ) => () => void
  }
  alerts: {
    listRules: (deviceId?: string) => Promise<Result<AlertRule[]>>
    createRule: (input: AlertRuleCreateInput) => Promise<Result<AlertRule>>
    updateRule: (id: string, patch: AlertRuleUpdateInput) => Promise<Result<AlertRule>>
    removeRule: (id: string) => Promise<Result<{ deleted: boolean }>>
    listEvents: (query?: AlertEventsQueryInput) => Promise<Result<AlertEvent[]>>
    listNotifications: (deviceId?: string) => Promise<Result<AlertNotificationRecord[]>>
    listExecutions: (deviceId?: string) => Promise<Result<RuleExecutionRecord[]>>
    onEvent: (listener: (notification: AlertNotification) => void) => () => void
  }
  devices: {
    list: () => Promise<Result<DeviceRecord[]>>
    get: (id: string) => Promise<Result<DeviceRecord>>
    create: (input: DeviceCreateInput) => Promise<Result<DeviceRecord>>
    update: (id: string, patch: DeviceUpdateInput) => Promise<Result<DeviceRecord>>
    remove: (id: string) => Promise<Result<{ deleted: boolean }>>
    serialPorts: () => Promise<Result<SerialPortInfo[]>>
  }
  reminders: {
    list: () => Promise<Result<ReminderRecord[]>>
    create: (input: ReminderInput) => Promise<Result<ReminderRecord>>
    update: (id: string, patch: ReminderPatch) => Promise<Result<ReminderRecord>>
    remove: (id: string) => Promise<Result<{ deleted: boolean }>>
    test: () => Promise<Result<{ ntfy: string; native: string }>>
  }
  window: {
    setTheme: (theme: ResolvedTheme) => void
  }
}
