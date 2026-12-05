import type { Settings, SettingsPatch } from '../schemas/settings'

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
  mqttStatus: 'not-configured' | 'disconnected' | 'connecting' | 'connected' | 'error'
}

export interface NexusApi {
  app: {
    getInfo: () => Promise<Result<AppInfo>>
  }
  settings: {
    get: () => Promise<Result<Settings>>
    update: (patch: SettingsPatch) => Promise<Result<Settings>>
  }
  diagnostics: {
    get: () => Promise<Result<DiagnosticsInfo>>
  }
  window: {
    setTheme: (theme: ResolvedTheme) => void
  }
}
