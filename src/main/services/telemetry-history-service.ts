import { BrowserWindow, dialog } from 'electron'
import { createWriteStream } from 'node:fs'
import { once } from 'node:events'
import type { TelemetryPoint } from '@shared/types/ipc'
import type { DeviceService } from './device-service'
import type { TelemetryRepository } from '../repositories/telemetry-repository'

export class TelemetryHistoryService {
  constructor(
    private readonly devices: DeviceService,
    private readonly telemetry: TelemetryRepository
  ) {}

  listDevice(deviceId: string, hours: 6 | 24 | 168): TelemetryPoint[] {
    this.devices.get(deviceId)
    return this.telemetry.list(deviceId, hours)
  }

  async exportDeviceCsv(deviceId: string): Promise<{ canceled: boolean; path?: string }> {
    this.devices.get(deviceId)
    const window = BrowserWindow.getFocusedWindow()
    const options = {
      title: 'Exporter l’historique',
      defaultPath: `nexus-${deviceId}-historique.csv`,
      filters: [{ name: 'CSV', extensions: ['csv'] }]
    }
    const result = window
      ? await dialog.showSaveDialog(window, options)
      : await dialog.showSaveDialog(options)
    if (result.canceled || !result.filePath) return { canceled: true }
    const output = createWriteStream(result.filePath, { encoding: 'utf8' })
    output.write('\uFEFFdate;mesure;valeur\r\n')
    for (let offset = 0; ; offset += 1000) {
      const rows = this.telemetry.csvRows(deviceId, offset, 1000)
      for (const row of rows) {
        const line = `${new Date(row.recorded_at).toISOString()};${row.metric_key};${row.value}\r\n`
        if (!output.write(line)) await once(output, 'drain')
      }
      if (rows.length < 1000) break
    }
    output.end()
    await once(output, 'finish')
    return { canceled: false, path: result.filePath }
  }
}
