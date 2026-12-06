import { BrowserWindow } from 'electron'
import { IPC_CHANNELS } from '@shared/constants/channels'
import {
  mqttCommandSchema,
  mqttConnectionSchema,
  mqttDeviceConfigIdSchema,
  mqttDeviceConfigSchema,
  type MqttCommandInput,
  type MqttConnectionInput
} from '@shared/schemas/mqtt'
import type { MqttCommandAck, MqttConnectionSettings, MqttDiagnostics, MqttDeviceConfig } from '@shared/types/ipc'
import { handle } from '../handle'
import type { MqttCommandService } from '../../services/mqtt-command-service'
import type { MqttManager } from '../../services/mqtt-manager'
import type { MqttSettingsService } from '../../services/mqtt-settings-service'
import { findMosquitto } from '../../mqtt/mosquitto'
import type { BrokerSupervisor } from '../../mqtt/broker-supervisor'
import { deviceIdSchema } from '@shared/schemas/project'
import type { MqttCredentialsService } from '../../services/mqtt-credentials-service'
import type { MqttConfigService } from '../../services/mqtt-config-service'

export function registerMqttHandlers(
  settings: MqttSettingsService,
  mqtt: MqttManager,
  commands: MqttCommandService,
  broker: BrokerSupervisor,
  credentials: MqttCredentialsService,
  config: MqttConfigService
): void {
  mqtt.onDeviceUpdate((device) => {
    for (const window of BrowserWindow.getAllWindows()) {
      if (!window.isDestroyed()) window.webContents.send(IPC_CHANNELS.MQTT_DEVICE_UPDATE, device)
    }
  })

  handle<undefined, MqttConnectionSettings>(IPC_CHANNELS.MQTT_SETTINGS_GET, null, () =>
    settings.getPublicSettings()
  )

  handle<MqttConnectionInput, MqttDiagnostics>(
    IPC_CHANNELS.MQTT_CONFIGURE,
    mqttConnectionSchema,
    async (input) => {
      await settings.save(input)
      await broker.start(input)
      mqtt.start(input)
      return mqtt.getDiagnostics(Boolean(findMosquitto()), broker.isManaged())
    }
  )

  handle<undefined, MqttDiagnostics>(IPC_CHANNELS.MQTT_DISCONNECT, null, async () => {
    await mqtt.disconnect()
    await broker.stop()
    settings.clear()
    return mqtt.getDiagnostics(Boolean(findMosquitto()), broker.isManaged())
  })

  handle<undefined, MqttDiagnostics>(IPC_CHANNELS.MQTT_STATUS, null, () =>
    mqtt.getDiagnostics(Boolean(findMosquitto()), broker.isManaged())
  )

  handle<MqttCommandInput, MqttCommandAck>(IPC_CHANNELS.MQTT_COMMAND, mqttCommandSchema, (input) =>
    commands.send(input)
  )

  handle<{ id: string }, Awaited<ReturnType<MqttCredentialsService['provisionDevice']>>>(
    IPC_CHANNELS.MQTT_PROVISION_DEVICE,
    deviceIdSchema,
    ({ id }) => credentials.provisionDevice(id)
  )

  handle<{ deviceId: string }, MqttDeviceConfig>(
    IPC_CHANNELS.MQTT_DEVICE_CONFIG_GET,
    mqttDeviceConfigIdSchema,
    ({ deviceId }) => config.get(deviceId)
  )
  handle<{ deviceId: string; settings: Record<string, string | number | boolean> }, MqttDeviceConfig>(
    IPC_CHANNELS.MQTT_DEVICE_CONFIG_SET,
    mqttDeviceConfigSchema,
    ({ deviceId, settings }) => config.set(deviceId, settings)
  )
}
