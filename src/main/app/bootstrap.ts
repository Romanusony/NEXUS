import { app, Menu, session } from 'electron'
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
import { MainWindowController } from '../windows/main-window'
import { TrayController } from '../windows/tray'
import { registerIpcHandlers } from '../ipc'
import { log } from '../core/logger'
import { IPC_CHANNELS } from '@shared/constants/channels'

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
    this.database = database
    this.settings = new SettingsService(database)
    const mqttSettings = new MqttSettingsService(database)

    const projectTypes = new ProjectTypeRepository(database)
    const projects = new ProjectRepository(database)
    const devices = new DeviceRepository(database)
    const telemetry = new TelemetryRepository(database)
    const dashboardsRepo = new DashboardRepository(database)
    const dashboards = new DashboardService(dashboardsRepo, projects)
    dashboards.ensureDefault()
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
    const mqttCommands = new MqttCommandService(
      mqtt,
      this.devices,
      projects,
      projectTypes,
      database,
      serial
    )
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
      void ntfy.notify(notification)
    })
    mqtt.onTelemetry((sample) => alerts.handleTelemetry(sample))
    serial.onTelemetry((sample) => alerts.handleTelemetry(sample))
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
      ntfy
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

    this.tray = new TrayController(this.mainWindow)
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

    this.mainWindow?.setQuitting(true)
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
