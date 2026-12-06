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
}
