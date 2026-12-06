import { IPC_CHANNELS } from '@shared/constants/channels'
import type { AppInfo, DiagnosticsInfo } from '@shared/types/ipc'
import { handle } from '../handle'
import { getAppInfo } from '../../services/app-info-service'
import { getDiagnostics } from '../../services/diagnostics-service'
import type { MqttManager } from '../../services/mqtt-manager'
import type { BrokerSupervisor } from '../../mqtt/broker-supervisor'

export function registerAppHandlers(mqtt: MqttManager, broker: BrokerSupervisor): void {
  handle<undefined, AppInfo>(IPC_CHANNELS.APP_GET_INFO, null, () => getAppInfo())
  handle<undefined, DiagnosticsInfo>(IPC_CHANNELS.DIAGNOSTICS_GET, null, () =>
    getDiagnostics(mqtt, broker)
  )
}
