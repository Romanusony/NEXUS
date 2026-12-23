import type { SettingsService } from '../services/settings-service'
import type { ProjectService } from '../services/project-service'
import type { DeviceService } from '../services/device-service'
import { registerAppHandlers } from './handlers/app'
import { registerDeviceHandlers } from './handlers/devices'
import { registerProjectHandlers } from './handlers/projects'
import { registerSettingsHandlers } from './handlers/settings'
import { registerWindowHandlers } from './handlers/window'
import { registerMqttHandlers } from './handlers/mqtt'
import type { MqttManager } from '../services/mqtt-manager'
import type { MqttSettingsService } from '../services/mqtt-settings-service'
import type { MqttCommandService } from '../services/mqtt-command-service'
import type { BrokerSupervisor } from '../mqtt/broker-supervisor'
import type { MqttCredentialsService } from '../services/mqtt-credentials-service'
import type { MqttConfigService } from '../services/mqtt-config-service'
import { registerDiscoveryHandlers } from './handlers/discovery'
import type { DeviceDiscoveryService } from '../services/device-discovery-service'
import { registerHistoryHandlers } from './handlers/history'
import type { TelemetryHistoryService } from '../services/telemetry-history-service'
import { registerPhotoHandlers } from './handlers/photos'
import type { DevicePhotoService } from '../services/device-photo-service'
import type { SerialManager } from '../services/serial-manager'
import { registerDashboardHandlers } from './handlers/dashboards'
import type { DashboardService } from '../services/dashboard-service'
import { registerAlertHandlers } from './handlers/alerts'
import type { AlertService } from '../services/alert-service'
import type { NtfyService } from '../services/ntfy-service'
import { registerBackupHandlers } from './handlers/backup'
import type { BackupService } from '../services/backup-service'
import { registerFloatingWidgetHandlers } from './handlers/floating-widgets'
import type { FloatingWidgetService } from '../services/floating-widget-service'
import type { FloatingWidgetWindows } from '../windows/floating-widget-windows'
import type { MainWindowController } from '../windows/main-window'
import type { UpdateService } from '../services/update-service'
import type { ReminderService } from '../services/reminder-service'
import { registerReminderHandlers } from './handlers/reminders'

export function registerIpcHandlers(
  settings: SettingsService,
  projects: ProjectService,
  devices: DeviceService,
  mqttSettings: MqttSettingsService,
  mqtt: MqttManager,
  mqttCommands: MqttCommandService,
  broker: BrokerSupervisor,
  mqttCredentials: MqttCredentialsService,
  mqttConfig: MqttConfigService,
  discovery: DeviceDiscoveryService,
  history: TelemetryHistoryService,
  photos: DevicePhotoService,
  serial: SerialManager,
  dashboards: DashboardService,
  alerts: AlertService,
  ntfy: NtfyService,
  backup: BackupService,
  floatingWidgets: FloatingWidgetService,
  floatingWidgetWindows: FloatingWidgetWindows,
  mainWindow: MainWindowController,
  updates: UpdateService,
  reminders: ReminderService
): void {
  registerBackupHandlers(backup)
  registerFloatingWidgetHandlers(floatingWidgets, floatingWidgetWindows, mainWindow)
  registerAppHandlers(mqtt, broker, mainWindow, updates)
  registerSettingsHandlers(settings, ntfy, reminders)
  registerProjectHandlers(projects)
  registerDeviceHandlers(devices, serial)
  registerWindowHandlers()
  registerMqttHandlers(mqttSettings, mqtt, mqttCommands, broker, mqttCredentials, mqttConfig)
  registerDiscoveryHandlers(discovery)
  registerHistoryHandlers(history)
  registerPhotoHandlers(photos)
  registerDashboardHandlers(dashboards, floatingWidgets, floatingWidgetWindows)
  registerAlertHandlers(alerts)
  registerReminderHandlers(reminders)
}
