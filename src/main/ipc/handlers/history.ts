import { IPC_CHANNELS } from '@shared/constants/channels'
import { telemetryHistoryQuerySchema } from '@shared/schemas/mqtt'
import type { TelemetryPoint } from '@shared/types/ipc'
import { handle } from '../handle'
import type { TelemetryHistoryService } from '../../services/telemetry-history-service'

interface HistoryQuery {
  deviceId: string
  hours: 6 | 24 | 168
}

export function registerHistoryHandlers(history: TelemetryHistoryService): void {
  handle<HistoryQuery, TelemetryPoint[]>(
    IPC_CHANNELS.TELEMETRY_HISTORY_GET,
    telemetryHistoryQuerySchema,
    ({ deviceId, hours }) => history.listDevice(deviceId, hours)
  )
  handle<{ deviceId: string }, { canceled: boolean; path?: string }>(
    IPC_CHANNELS.TELEMETRY_HISTORY_EXPORT,
    telemetryHistoryQuerySchema.pick({ deviceId: true }),
    ({ deviceId }) => history.exportDeviceCsv(deviceId)
  )
}
