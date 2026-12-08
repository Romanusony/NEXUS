import { contextBridge, ipcRenderer } from 'electron'
import { IPC_CHANNELS } from '@shared/constants/channels'
import type { NexusApi } from '@shared/types/ipc'

const api: NexusApi = {
  app: {
    getInfo: () => ipcRenderer.invoke(IPC_CHANNELS.APP_GET_INFO)
  },
  clipboard: {
    writeText: (text) => ipcRenderer.invoke(IPC_CHANNELS.CLIPBOARD_WRITE_TEXT, { text })
  },
  settings: {
    get: () => ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_GET),
    update: (patch) => ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_UPDATE, patch),
    testNtfy: () => ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_TEST_NTFY)
  },
  diagnostics: {
    get: () => ipcRenderer.invoke(IPC_CHANNELS.DIAGNOSTICS_GET)
  },
  mqtt: {
    getSettings: () => ipcRenderer.invoke(IPC_CHANNELS.MQTT_SETTINGS_GET),
    configure: (settings) => ipcRenderer.invoke(IPC_CHANNELS.MQTT_CONFIGURE, settings),
    disconnect: () => ipcRenderer.invoke(IPC_CHANNELS.MQTT_DISCONNECT),
    getStatus: () => ipcRenderer.invoke(IPC_CHANNELS.MQTT_STATUS),
    sendCommand: (input) => ipcRenderer.invoke(IPC_CHANNELS.MQTT_COMMAND, input),
    onDeviceUpdate: (listener) => {
      const wrapped = (
        _event: Electron.IpcRendererEvent,
        device: Parameters<typeof listener>[0]
      ): void => listener(device)
      ipcRenderer.on(IPC_CHANNELS.MQTT_DEVICE_UPDATE, wrapped)
      return () => ipcRenderer.removeListener(IPC_CHANNELS.MQTT_DEVICE_UPDATE, wrapped)
    },
    getDeviceAccess: () => ipcRenderer.invoke(IPC_CHANNELS.MQTT_DEVICE_ACCESS_GET),
    getDeviceConfig: (deviceId) =>
      ipcRenderer.invoke(IPC_CHANNELS.MQTT_DEVICE_CONFIG_GET, { deviceId }),
    setDeviceConfig: (input) => ipcRenderer.invoke(IPC_CHANNELS.MQTT_DEVICE_CONFIG_SET, input)
  },
  discovery: {
    getCandidates: () => ipcRenderer.invoke(IPC_CHANNELS.DISCOVERY_CANDIDATES_GET),
    onCandidates: (listener) => {
      const wrapped = (_event: Electron.IpcRendererEvent, candidates: Parameters<typeof listener>[0]): void => listener(candidates)
      ipcRenderer.on(IPC_CHANNELS.DISCOVERY_CANDIDATES_UPDATE, wrapped)
      return () => ipcRenderer.removeListener(IPC_CHANNELS.DISCOVERY_CANDIDATES_UPDATE, wrapped)
    }
  },
  history: {
    getDevice: (deviceId, hours) =>
      ipcRenderer.invoke(IPC_CHANNELS.TELEMETRY_HISTORY_GET, { deviceId, hours })
  },
  photos: {
    list: (deviceId) => ipcRenderer.invoke(IPC_CHANNELS.PHOTO_LIST, { deviceId }),
    preview: (deviceId, name) => ipcRenderer.invoke(IPC_CHANNELS.PHOTO_PREVIEW, { deviceId, name }),
    upload: (deviceId, jpegBase64) => ipcRenderer.invoke(IPC_CHANNELS.PHOTO_UPLOAD, { deviceId, jpegBase64 }),
    delete: (deviceId, name) => ipcRenderer.invoke(IPC_CHANNELS.PHOTO_DELETE, { deviceId, name })
  },
  projects: {
    types: () => ipcRenderer.invoke(IPC_CHANNELS.PROJECT_TYPES_LIST),
    createType: (input) => ipcRenderer.invoke(IPC_CHANNELS.PROJECT_TYPES_CREATE, input),
    updateType: (id, input) => ipcRenderer.invoke(IPC_CHANNELS.PROJECT_TYPES_UPDATE, { id, definition: input }),
    removeType: (id) => ipcRenderer.invoke(IPC_CHANNELS.PROJECT_TYPES_DELETE, { id }),
    duplicateType: (id) => ipcRenderer.invoke(IPC_CHANNELS.PROJECT_TYPES_DUPLICATE, { id }),
    exportType: (id) => ipcRenderer.invoke(IPC_CHANNELS.PROJECT_TYPES_EXPORT, { id }),
    importType: () => ipcRenderer.invoke(IPC_CHANNELS.PROJECT_TYPES_IMPORT),
    list: () => ipcRenderer.invoke(IPC_CHANNELS.PROJECTS_LIST),
    get: (id) => ipcRenderer.invoke(IPC_CHANNELS.PROJECTS_GET, { id }),
    create: (input) => ipcRenderer.invoke(IPC_CHANNELS.PROJECTS_CREATE, input),
    update: (id, patch) => ipcRenderer.invoke(IPC_CHANNELS.PROJECTS_UPDATE, { id, patch }),
    remove: (id) => ipcRenderer.invoke(IPC_CHANNELS.PROJECTS_DELETE, { id }),
    exportProject: (id) => ipcRenderer.invoke(IPC_CHANNELS.PROJECTS_EXPORT, { id }),
    importProject: () => ipcRenderer.invoke(IPC_CHANNELS.PROJECTS_IMPORT)
  },
  dashboards: {
    list: () => ipcRenderer.invoke(IPC_CHANNELS.DASHBOARDS_LIST),
    get: (id) => ipcRenderer.invoke(IPC_CHANNELS.DASHBOARDS_GET, { id }),
    create: (input) => ipcRenderer.invoke(IPC_CHANNELS.DASHBOARDS_CREATE, input),
    update: (id, patch) => ipcRenderer.invoke(IPC_CHANNELS.DASHBOARDS_UPDATE, { id, patch }),
    remove: (id) => ipcRenderer.invoke(IPC_CHANNELS.DASHBOARDS_DELETE, { id })
  },
  alerts: {
    listRules: (deviceId) => ipcRenderer.invoke(IPC_CHANNELS.ALERTS_RULES_LIST, deviceId ? { deviceId } : {}),
    createRule: (input) => ipcRenderer.invoke(IPC_CHANNELS.ALERTS_RULES_CREATE, input),
    updateRule: (id, patch) => ipcRenderer.invoke(IPC_CHANNELS.ALERTS_RULES_UPDATE, { id, patch }),
    removeRule: (id) => ipcRenderer.invoke(IPC_CHANNELS.ALERTS_RULES_DELETE, { id }),
    listEvents: (query) => ipcRenderer.invoke(IPC_CHANNELS.ALERTS_EVENTS_LIST, query ?? {}),
    onEvent: (listener) => {
      const wrapped = (
        _event: Electron.IpcRendererEvent,
        notification: Parameters<typeof listener>[0]
      ): void => listener(notification)
      ipcRenderer.on(IPC_CHANNELS.ALERTS_EVENT, wrapped)
      return () => ipcRenderer.removeListener(IPC_CHANNELS.ALERTS_EVENT, wrapped)
    }
  },
  devices: {
    list: () => ipcRenderer.invoke(IPC_CHANNELS.DEVICES_LIST),
    get: (id) => ipcRenderer.invoke(IPC_CHANNELS.DEVICES_GET, { id }),
    create: (input) => ipcRenderer.invoke(IPC_CHANNELS.DEVICES_CREATE, input),
    update: (id, patch) => ipcRenderer.invoke(IPC_CHANNELS.DEVICES_UPDATE, { id, patch }),
    remove: (id) => ipcRenderer.invoke(IPC_CHANNELS.DEVICES_DELETE, { id }),
    serialPorts: () => ipcRenderer.invoke(IPC_CHANNELS.DEVICES_SERIAL_PORTS)
  },
  window: {
    setTheme: (theme) => ipcRenderer.send(IPC_CHANNELS.WINDOW_SET_THEME, theme)
  }
}

contextBridge.exposeInMainWorld('nexus', api)
