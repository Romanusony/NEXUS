import { contextBridge, ipcRenderer } from 'electron'
import { IPC_CHANNELS } from '@shared/constants/channels'
import type { NexusApi } from '@shared/types/ipc'

const api: NexusApi = {
  app: {
    getInfo: () => ipcRenderer.invoke(IPC_CHANNELS.APP_GET_INFO)
  },
  settings: {
    get: () => ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_GET),
    update: (patch) => ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_UPDATE, patch)
  },
  diagnostics: {
    get: () => ipcRenderer.invoke(IPC_CHANNELS.DIAGNOSTICS_GET)
  },
  window: {
    setTheme: (theme) => ipcRenderer.send(IPC_CHANNELS.WINDOW_SET_THEME, theme)
  }
}

contextBridge.exposeInMainWorld('nexus', api)
