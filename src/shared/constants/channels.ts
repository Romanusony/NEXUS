export const IPC_CHANNELS = {
  APP_GET_INFO: 'app:get-info',
  SETTINGS_GET: 'settings:get',
  SETTINGS_UPDATE: 'settings:update',
  DIAGNOSTICS_GET: 'diagnostics:get',
  WINDOW_SET_THEME: 'window:set-theme'
} as const

export type IpcChannel = (typeof IPC_CHANNELS)[keyof typeof IPC_CHANNELS]
