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

export function registerDeviceHandlers(devices: DeviceService): void {
  handle<undefined, DeviceRecord[]>(IPC_CHANNELS.DEVICES_LIST, null, () => devices.list())

  handle<{ id: string }, DeviceRecord>(IPC_CHANNELS.DEVICES_GET, deviceIdSchema, ({ id }) =>
    devices.get(id)
  )

  handle<DeviceCreateInput, DeviceRecord>(
    IPC_CHANNELS.DEVICES_CREATE,
    deviceCreateSchema,
    (input) => devices.create(input)
  )

  handle<{ id: string; patch: DeviceUpdateInput }, DeviceRecord>(
    IPC_CHANNELS.DEVICES_UPDATE,
    deviceUpdateEnvelopeSchema,
    ({ id, patch }) => devices.update(id, patch)
  )

  handle<{ id: string }, { deleted: boolean }>(
    IPC_CHANNELS.DEVICES_DELETE,
    deviceIdSchema,
    ({ id }) => devices.delete(id)
  )
}
