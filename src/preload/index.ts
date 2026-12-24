import { contextBridge, ipcRenderer } from 'electron'
import { IPC_CHANNELS } from '@shared/constants/channels'
import type { NexusApi } from '@shared/types/ipc'

import type { Link } from '@shared/schemas/links'
const api: NexusApi = {
  studio: (q) => ipcRenderer.invoke(IPC_CHANNELS.STUDIO, q),
  scope: (q) => ipcRenderer.invoke(IPC_CHANNELS.SCOPE, q),
  links: {
    request: (r) => ipcRenderer.invoke(IPC_CHANNELS.LINK, r),
    listen: (callback) => {
      const handler = (_: Electron.IpcRendererEvent, links: Link[]) => callback(links)
      ipcRenderer.on(IPC_CHANNELS.LINK_EVENT, handler)
      return () => {
        ipcRenderer.removeListener(IPC_CHANNELS.LINK_EVENT, handler)
      }
    }
  },
  wled: {
    setState: (input) => ipcRenderer.invoke(IPC_CHANNELS.WLED_SET_STATE, input),
    getPresets: (input) => ipcRenderer.invoke(IPC_CHANNELS.WLED_GET_PRESETS, input),
    applyPreset: (input) => ipcRenderer.invoke(IPC_CHANNELS.WLED_APPLY_PRESET, input),
    discover: (mdnsOnly = false) => ipcRenderer.invoke(IPC_CHANNELS.WLED_DISCOVER, mdnsOnly),
    getStatus: (input) => ipcRenderer.invoke(IPC_CHANNELS.WLED_GET_STATUS, input)
  },
  widgets: {
    list: () => ipcRenderer.invoke(IPC_CHANNELS.FLOATING_WIDGETS_LIST),
    get: (id) => ipcRenderer.invoke(IPC_CHANNELS.FLOATING_WIDGETS_GET, { id }),
    open: (dashboardId, widgetId) =>
      ipcRenderer.invoke(IPC_CHANNELS.FLOATING_WIDGETS_OPEN, { dashboardId, widgetId }),
    update: (id, patch) => ipcRenderer.invoke(IPC_CHANNELS.FLOATING_WIDGETS_UPDATE, { id, patch }),
    close: (id) => ipcRenderer.invoke(IPC_CHANNELS.FLOATING_WIDGETS_CLOSE, { id }),
    edit: (id) => ipcRenderer.invoke(IPC_CHANNELS.FLOATING_WIDGETS_EDIT, { id })
  },
  backup: {
    export: () => ipcRenderer.invoke(IPC_CHANNELS.BACKUP_EXPORT),
    restore: () => ipcRenderer.invoke(IPC_CHANNELS.BACKUP_RESTORE),
    exportApp: () => ipcRenderer.invoke(IPC_CHANNELS.BACKUP_EXPORT_APP),
    importApp: () => ipcRenderer.invoke(IPC_CHANNELS.BACKUP_IMPORT_APP)
  },
  app: {
    getInfo: () => ipcRenderer.invoke(IPC_CHANNELS.APP_GET_INFO),
    showMain: () => ipcRenderer.invoke(IPC_CHANNELS.APP_SHOW_MAIN),
    rendererReady: () => ipcRenderer.invoke(IPC_CHANNELS.APP_RENDERER_READY),
    checkForUpdate: () => ipcRenderer.invoke(IPC_CHANNELS.APP_CHECK_UPDATE),
    downloadUpdate: () => ipcRenderer.invoke(IPC_CHANNELS.APP_DOWNLOAD_UPDATE),
    onUpdateProgress: (listener) => {
      const wrapped = (
        _event: Electron.IpcRendererEvent,
        progress: Parameters<typeof listener>[0]
      ): void => listener(progress)
      ipcRenderer.on(IPC_CHANNELS.APP_UPDATE_PROGRESS, wrapped)
      return () => ipcRenderer.removeListener(IPC_CHANNELS.APP_UPDATE_PROGRESS, wrapped)
    }
  },
  clipboard: {
    writeText: (text) => ipcRenderer.invoke(IPC_CHANNELS.CLIPBOARD_WRITE_TEXT, { text })
  },
  wifi: {
    scan: () => ipcRenderer.invoke(IPC_CHANNELS.WIFI_SCAN)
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
      const wrapped = (
        _event: Electron.IpcRendererEvent,
        candidates: Parameters<typeof listener>[0]
      ): void => listener(candidates)
      ipcRenderer.on(IPC_CHANNELS.DISCOVERY_CANDIDATES_UPDATE, wrapped)
      return () => ipcRenderer.removeListener(IPC_CHANNELS.DISCOVERY_CANDIDATES_UPDATE, wrapped)
    }
  },
  history: {
    getDevice: (deviceId, hours) =>
      ipcRenderer.invoke(IPC_CHANNELS.TELEMETRY_HISTORY_GET, { deviceId, hours }),
    exportCsv: (deviceId) => ipcRenderer.invoke(IPC_CHANNELS.TELEMETRY_HISTORY_EXPORT, { deviceId })
  },
  photos: {
    list: (deviceId) => ipcRenderer.invoke(IPC_CHANNELS.PHOTO_LIST, { deviceId }),
    preview: (deviceId, name) => ipcRenderer.invoke(IPC_CHANNELS.PHOTO_PREVIEW, { deviceId, name }),
    upload: (deviceId, jpegBase64) =>
      ipcRenderer.invoke(IPC_CHANNELS.PHOTO_UPLOAD, { deviceId, jpegBase64 }),
    delete: (deviceId, name) => ipcRenderer.invoke(IPC_CHANNELS.PHOTO_DELETE, { deviceId, name })
  },
  projects: {
    types: () => ipcRenderer.invoke(IPC_CHANNELS.PROJECT_TYPES_LIST),
    createType: (input) => ipcRenderer.invoke(IPC_CHANNELS.PROJECT_TYPES_CREATE, input),
    updateType: (id, input) =>
      ipcRenderer.invoke(IPC_CHANNELS.PROJECT_TYPES_UPDATE, { id, definition: input }),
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
    remove: (id) => ipcRenderer.invoke(IPC_CHANNELS.DASHBOARDS_DELETE, { id }),
    onActivateWidget: (listener) => {
      const wrapped = (
        _event: Electron.IpcRendererEvent,
        target: Parameters<typeof listener>[0]
      ): void => listener(target)
      ipcRenderer.on(IPC_CHANNELS.DASHBOARD_WIDGET_ACTIVATE, wrapped)
      return () => ipcRenderer.removeListener(IPC_CHANNELS.DASHBOARD_WIDGET_ACTIVATE, wrapped)
    }
  },
  alerts: {
    listRules: (deviceId) =>
      ipcRenderer.invoke(IPC_CHANNELS.ALERTS_RULES_LIST, deviceId ? { deviceId } : {}),
    createRule: (input) => ipcRenderer.invoke(IPC_CHANNELS.ALERTS_RULES_CREATE, input),
    updateRule: (id, patch) => ipcRenderer.invoke(IPC_CHANNELS.ALERTS_RULES_UPDATE, { id, patch }),
    removeRule: (id) => ipcRenderer.invoke(IPC_CHANNELS.ALERTS_RULES_DELETE, { id }),
    listEvents: (query) => ipcRenderer.invoke(IPC_CHANNELS.ALERTS_EVENTS_LIST, query ?? {}),
    listNotifications: (deviceId) =>
      ipcRenderer.invoke(IPC_CHANNELS.ALERTS_NOTIFICATIONS_LIST, deviceId ? { deviceId } : {}),
    listExecutions: (deviceId) =>
      ipcRenderer.invoke(IPC_CHANNELS.ALERTS_EXECUTIONS_LIST, deviceId ? { deviceId } : {}),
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
  reminders: {
    list: () => ipcRenderer.invoke(IPC_CHANNELS.REMINDERS_LIST),
    create: (input) => ipcRenderer.invoke(IPC_CHANNELS.REMINDERS_CREATE, input),
    update: (id, patch) => ipcRenderer.invoke(IPC_CHANNELS.REMINDERS_UPDATE, { id, patch }),
    remove: (id) => ipcRenderer.invoke(IPC_CHANNELS.REMINDERS_DELETE, { id }),
    test: () => ipcRenderer.invoke(IPC_CHANNELS.REMINDERS_TEST)
  },
  window: {
    setTheme: (theme) => ipcRenderer.send(IPC_CHANNELS.WINDOW_SET_THEME, theme)
  }
}

contextBridge.exposeInMainWorld('nexus', api)
