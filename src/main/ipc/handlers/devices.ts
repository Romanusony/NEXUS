import { IPC_CHANNELS } from '@shared/constants/channels'
import {
  deviceCreateSchema,
  deviceIdSchema,
  deviceUpdateEnvelopeSchema,
  type DeviceCreateInput,
  type DeviceUpdateInput
} from '@shared/schemas/project'
import type { DeviceRecord } from '@shared/types/project'
import { handle } from '../handle'
import type { DeviceService } from '../../services/device-service'
import type { SerialManager, SerialPortInfo } from '../../services/serial-manager'

export function registerDeviceHandlers(devices: DeviceService, serial: SerialManager): void {
  handle<undefined, DeviceRecord[]>(IPC_CHANNELS.DEVICES_LIST, null, () => devices.list())

  handle<{ id: string }, DeviceRecord>(IPC_CHANNELS.DEVICES_GET, deviceIdSchema, ({ id }) =>
    devices.get(id)
  )

  handle<DeviceCreateInput, DeviceRecord>(
    IPC_CHANNELS.DEVICES_CREATE,
    deviceCreateSchema,
    async (input) => {
      const device = devices.create(input)
      await serial.syncPorts()
      return device
    }
  )

  handle<{ id: string; patch: DeviceUpdateInput }, DeviceRecord>(
    IPC_CHANNELS.DEVICES_UPDATE,
    deviceUpdateEnvelopeSchema,
    async ({ id, patch }) => {
      const device = devices.update(id, patch)
      await serial.syncPorts()
      return device
    }
  )

  handle<{ id: string }, { deleted: boolean }>(
    IPC_CHANNELS.DEVICES_DELETE,
    deviceIdSchema,
    async ({ id }) => {
      const result = devices.delete(id)
      await serial.syncPorts()
      return result
    }
  )

  handle<undefined, SerialPortInfo[]>(IPC_CHANNELS.DEVICES_SERIAL_PORTS, null, () => serial.listPorts())
}
