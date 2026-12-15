import { app, Menu, Notification, session } from 'electron'
import { randomUUID } from 'node:crypto'
import { NexusDatabase } from '../db/database'
import { DeviceRepository } from '../repositories/device-repository'
import { TelemetryRepository } from '../repositories/telemetry-repository'
import { ProjectRepository } from '../repositories/project-repository'
import { ProjectTypeRepository } from '../repositories/project-type-repository'
import { DashboardRepository } from '../repositories/dashboard-repository'
import { DeviceService } from '../services/device-service'
import { ProjectService } from '../services/project-service'
import { MqttManager } from '../services/mqtt-manager'
import { MqttSettingsService } from '../services/mqtt-settings-service'
import { MqttCommandService } from '../services/mqtt-command-service'
import { MqttCredentialsService } from '../services/mqtt-credentials-service'
import { MqttConfigService } from '../services/mqtt-config-service'
import { DeviceDiscoveryService } from '../services/device-discovery-service'
import { TelemetryHistoryService } from '../services/telemetry-history-service'
import { DevicePhotoService } from '../services/device-photo-service'
import { DashboardService } from '../services/dashboard-service'
import { SerialManager } from '../services/serial-manager'
import { AlertRepository } from '../repositories/alert-repository'
import { AlertService } from '../services/alert-service'
import { NtfyService } from '../services/ntfy-service'
import { BrokerSupervisor } from '../mqtt/broker-supervisor'
import { SettingsService } from '../services/settings-service'
import { BackupService } from '../services/backup-service'
import { FloatingWidgetRepository } from '../repositories/floating-widget-repository'
import { FloatingWidgetService } from '../services/floating-widget-service'
import { FloatingWidgetWindows } from '../windows/floating-widget-windows'
import { QuickPanelWindow } from '../windows/quick-panel-window'
import { MainWindowController } from '../windows/main-window'
import { TrayController } from '../windows/tray'
import { registerIpcHandlers } from '../ipc'
import { log } from '../core/logger'
import { IPC_CHANNELS } from '@shared/constants/channels'
import { UpdateService } from '../services/update-service'

export class NexusApplication {
  private database: NexusDatabase | null = null
  private settings: SettingsService | null = null
  private projects: ProjectService | null = null
  private devices: DeviceService | null = null
  private mqtt: MqttManager | null = null
  private broker: BrokerSupervisor | null = null
  private discovery: DeviceDiscoveryService | null = null
  private serial: SerialManager | null = null
  private mainWindow: MainWindowController | null = null
  private tray: TrayController | null = null
  private floatingWidgetWindows: FloatingWidgetWindows | null = null
  private quickPanelWindow: QuickPanelWindow | null = null
  private maintenanceTimer: ReturnType<typeof setInterval> | null = null
  private scheduleTimer: ReturnType<typeof setInterval> | null = null
  private started = false

  async start(): Promise<void> {
    if (this.started) {
      return
    }
    this.started = true

    await app.whenReady()

    app.setAppUserModelId('com.nexus.controlcenter')
    Menu.setApplicationMenu(null)

    session.defaultSession.setPermissionRequestHandler((_webContents, _permission, callback) =>
      callback(false)
    )

    app.on('web-contents-created', (_event, contents) => {
      contents.setWindowOpenHandler(() => ({ action: 'deny' }))
      contents.on('will-attach-webview', (event) => event.preventDefault())
    })

    const database = new NexusDatabase()
    const backup = new BackupService(database)
    this.database = database
    this.settings = new SettingsService(database)
    if (app.isPackaged) {
      const startAtLogin = this.settings.get().startAtLogin
      app.setLoginItemSettings({ openAtLogin: startAtLogin })
      log.info('Windows startup preference applied', {
        requested: startAtLogin,
        registered: app.getLoginItemSettings().openAtLogin
      })
    }
    const mqttSettings = new MqttSettingsService(database)

    const projectTypes = new ProjectTypeRepository(database)
    const projects = new ProjectRepository(database)
    const devices = new DeviceRepository(database)
    const telemetry = new TelemetryRepository(database)
    const maintain = (): void => {
      try {
        const config = this.settings!.get()
        telemetry.maintain(Date.now(), config.telemetryRetentionDays, config.alertRetentionDays)
      } catch (error) {
        log.error('NEXUS history maintenance failed', error)
      }
    }
    this.maintenanceTimer = setInterval(maintain, 60 * 60 * 1000)
    const checkScheduledNotification = (): void => {
      const settings = this.settings?.get()
      if (!settings?.scheduledNotificationEnabled) return
      const now = new Date()
      const dateKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
      const timeKey = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
      if (
        timeKey !== settings.scheduledNotificationTime ||
        !settings.scheduledNotificationDays.includes(now.getDay()) ||
        database.getSetting('schedule.last-fired') === dateKey
      )
        return
      database.setSetting('schedule.last-fired', dateKey)
      const id = randomUUID()
      database.run(
        `INSERT INTO notifications (id, source, severity, title, message, created_at)
         VALUES (?, 'schedule', 'info', 'Rappel NEXUS', ?, ?)`,
        id,
        settings.scheduledNotificationMessage,
        Date.now()
      )
      database.run(
        `INSERT INTO rule_executions (id, kind, status, message, details_json, created_at)
         VALUES (?, 'schedule', 'succeeded', ?, '{}', ?)`,
        randomUUID(),
        settings.scheduledNotificationMessage,
        Date.now()
      )
      if (Notification.isSupported())
        new Notification({
          title: 'Rappel NEXUS',
          body: settings.scheduledNotificationMessage
        }).show()
    }
    checkScheduledNotification()
    this.scheduleTimer = setInterval(checkScheduledNotification, 15_000)
    const dashboardsRepo = new DashboardRepository(database)
    const dashboards = new DashboardService(dashboardsRepo, projects)
    dashboards.ensureDefault()
    const floatingWidgets = new FloatingWidgetService(
      new FloatingWidgetRepository(database),
      dashboards
    )
    this.floatingWidgetWindows = new FloatingWidgetWindows(floatingWidgets)
    const alertsRepo = new AlertRepository(database)
    const alerts = new AlertService(alertsRepo, devices)
    const ntfy = new NtfyService(this.settings, devices)
    const mqtt = new MqttManager(devices, telemetry)
    this.mqtt = mqtt
    const broker = new BrokerSupervisor()
    this.broker = broker
    const serial = new SerialManager(devices, telemetry)
    this.serial = serial

    projectTypes.seedBuiltins()
    this.devices = new DeviceService(devices, projects)
    this.projects = new ProjectService(this.database, projects, devices, projectTypes, this.devices)

    this.mainWindow = new MainWindowController(this.settings)
    const updates = new UpdateService()
    const mqttCommands = new MqttCommandService(
      mqtt,
      this.devices,
      projects,
      projectTypes,
      database,
      serial
    )
    alerts.onCommandAction(async (action, event) => {
      const target = devices.get(event.deviceId)
      const id = randomUUID()
      const message = `Commande automatique « ${action.command} »`
      try {
        if (!target) throw new Error('Appareil introuvable.')
        const ack = await mqttCommands.send({
          deviceId: target.mqttClientId,
          command: action.command,
          args: action.args
        })
        database.run(
          `INSERT INTO rule_executions (id, rule_id, device_id, kind, status, message, details_json, created_at)
           VALUES (?, ?, ?, 'command', ?, ?, ?, ?)`,
          id,
          event.ruleId,
          event.deviceId,
          ack.ok ? 'succeeded' : 'failed',
          message,
          JSON.stringify({ command: action.command }),
          Date.now()
        )
      } catch (error) {
        database.run(
          `INSERT INTO rule_executions (id, rule_id, device_id, kind, status, message, details_json, created_at)
           VALUES (?, ?, ?, 'command', 'failed', ?, ?, ?)`,
          id,
          event.ruleId,
          event.deviceId,
          message,
          JSON.stringify({
            command: action.command,
            error: error instanceof Error ? error.message : String(error)
          }),
          Date.now()
        )
        log.warn('Automated alert command failed', {
          ruleId: event.ruleId,
          deviceId: event.deviceId
        })
      }
    })
    alerts.onWidgetAction((action) => {
      try {
        const target = dashboards.get(action.dashboardId)
        if (!target.layout.some((item) => item.i === action.widgetId)) return
      } catch {
        return
      }
      this.mainWindow?.show()
      this.mainWindow?.send(IPC_CHANNELS.DASHBOARD_WIDGET_ACTIVATE, action)
    })
    const mqttCredentials = new MqttCredentialsService(broker, mqttSettings)
    const mqttConfig = new MqttConfigService(database, this.devices, mqtt, serial)
    mqttConfig.start()
    const discovery = new DeviceDiscoveryService()
    discovery.start()
    this.discovery = discovery
    const history = new TelemetryHistoryService(this.devices, telemetry)
    const photos = new DevicePhotoService(mqtt, this.devices)
    alerts.onEvent((notification) => {
      this.mainWindow?.send(IPC_CHANNELS.ALERTS_EVENT, notification)
      const event = notification.event
      const device = devices.get(event.deviceId)
      const title = notification.type === 'triggered' ? 'Alerte NEXUS' : 'Alerte résolue'
      const message = `${device?.name ?? 'Appareil'} · ${event.metricKey} ${event.operator} ${event.threshold} (mesure ${event.value})`
      database.run(
        `INSERT INTO notifications (id, source, severity, title, message, device_id, rule_id, created_at)
         VALUES (?, 'alert', ?, ?, ?, ?, ?, ?)`,
        randomUUID(),
        notification.type === 'triggered' ? 'warning' : 'info',
        title,
        message,
        event.deviceId,
        event.ruleId,
        Date.now()
      )
      database.run(
        `INSERT INTO rule_executions (id, rule_id, device_id, kind, status, message, details_json, created_at)
         VALUES (?, ?, ?, ?, 'succeeded', ?, ?, ?)`,
        randomUUID(),
        event.ruleId,
        event.deviceId,
        notification.type,
        message,
        JSON.stringify({ eventId: event.id, value: event.value, threshold: event.threshold }),
        Date.now()
      )
      if (notification.type === 'triggered' && Notification.isSupported()) {
        new Notification({ title, body: message }).show()
      }
      void ntfy.notify(notification)
    })
    mqtt.onTelemetry((sample) => alerts.handleTelemetry(sample))
    serial.onTelemetry((sample) => alerts.handleTelemetry(sample))
    const handleDeviceStatus = (device: { id: string; status: string }): void => {
      if (device.status !== 'online' && device.status !== 'offline') return
      alerts.handleTelemetry({
        deviceId: device.id,
        values: { device_status: device.status === 'online' ? 1 : 0 },
        receivedAt: Date.now()
      })
    }
    mqtt.onDeviceUpdate(handleDeviceStatus)
    serial.onDeviceUpdate(handleDeviceStatus)
    registerIpcHandlers(
      this.settings,
      this.projects,
      this.devices,
      mqttSettings,
      mqtt,
      mqttCommands,
      broker,
      mqttCredentials,
      mqttConfig,
      discovery,
      history,
      photos,
      serial,
      dashboards,
      alerts,
      ntfy,
      backup,
      floatingWidgets,
      this.floatingWidgetWindows,
      this.mainWindow,
      updates
    )

    serial.onDeviceUpdate((device) => this.mainWindow?.send('mqtt:device-update', device))
    serial.start()

    try {
      const credentials = await mqttSettings.getCredentials()
      if (credentials) {
        const deviceAccount = await mqttSettings.getOrCreateDeviceAccount()
        await broker.start(credentials, deviceAccount)
        mqtt.start(credentials)
      }
    } catch (error) {
      log.error('Unable to restore MQTT connection settings', error)
    }
    this.mainWindow.create()

    for (const widget of floatingWidgets.list()) this.floatingWidgetWindows?.open(widget.id)

    this.quickPanelWindow = new QuickPanelWindow()
    this.tray = new TrayController(this.mainWindow, this.quickPanelWindow)
    this.tray.create()

    log.info('NEXUS started', {
      version: app.getVersion(),
      packaged: app.isPackaged
    })
  }

  showMainWindow(): void {
    this.mainWindow?.show()
  }

  async shutdown(): Promise<void> {
    if (!this.started) {
      return
    }
    this.started = false

    if (this.maintenanceTimer) clearInterval(this.maintenanceTimer)
    this.maintenanceTimer = null
    if (this.scheduleTimer) clearInterval(this.scheduleTimer)
    this.scheduleTimer = null

    this.mainWindow?.setQuitting(true)
    this.floatingWidgetWindows?.destroyAll()
    this.floatingWidgetWindows = null
    this.quickPanelWindow?.destroy()
    this.quickPanelWindow = null
    try {
      await this.mqtt?.disconnect()
      await this.serial?.stop()
      await this.broker?.stop()
      this.discovery?.stop()
    } catch (error) {
      log.error('Unable to stop MQTT cleanly', error)
    }
    this.mainWindow?.destroy()
    this.mainWindow = null

    this.tray?.destroy()
    this.tray = null

    this.database?.close()
    this.database = null
    this.settings = null
    this.projects = null
    this.devices = null
    this.mqtt = null
    this.broker = null
    this.discovery = null
    this.serial = null
    log.info('NEXUS stopped')
  }
}
