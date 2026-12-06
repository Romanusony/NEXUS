import { BrowserWindow } from 'electron'
import { IPC_CHANNELS } from '@shared/constants/channels'
import { handle } from '../handle'
import type { DeviceDiscoveryService } from '../../services/device-discovery-service'

export function registerDiscoveryHandlers(discovery: DeviceDiscoveryService): void {
  discovery.onChange((state) => {
    for (const window of BrowserWindow.getAllWindows()) {
      if (!window.isDestroyed()) {
        window.webContents.send(IPC_CHANNELS.DISCOVERY_CANDIDATES_UPDATE, state)
      }
    }
  })

  handle<undefined, ReturnType<DeviceDiscoveryService['list']>>(
    IPC_CHANNELS.DISCOVERY_CANDIDATES_GET,
    null,
    () => discovery.list()
  )
}
