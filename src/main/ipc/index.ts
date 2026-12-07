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
  ntfy: NtfyService
): void {
  registerAppHandlers(mqtt, broker)
  registerSettingsHandlers(settings, ntfy)
  registerProjectHandlers(projects)
  registerDeviceHandlers(devices, serial)
  registerWindowHandlers()
  registerMqttHandlers(mqttSettings, mqtt, mqttCommands, broker, mqttCredentials, mqttConfig)
  registerDiscoveryHandlers(discovery)
  registerHistoryHandlers(history)
  registerPhotoHandlers(photos)
  registerDashboardHandlers(dashboards)
  registerAlertHandlers(alerts)
}
