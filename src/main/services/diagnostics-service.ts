import { app } from 'electron'
import { statSync } from 'node:fs'
import type { DiagnosticsInfo, DiagnosticsProcess } from '@shared/types/ipc'
import { getDatabasePath } from '../core/paths'
import type { MqttManager } from './mqtt-manager'
import { findMosquitto } from '../mqtt/mosquitto'
import type { BrokerSupervisor } from '../mqtt/broker-supervisor'

export async function getDiagnostics(
  mqtt: MqttManager,
  broker: BrokerSupervisor
): Promise<DiagnosticsInfo> {
  const memory = await process.getProcessMemoryInfo()
  const cpu = process.getCPUUsage()

  const processes: DiagnosticsProcess[] = app.getAppMetrics().map((metric) => ({
    pid: metric.pid,
    type: metric.type,
    cpuPercent: metric.cpu.percentCPUUsage,
    workingSetBytes: metric.memory.workingSetSize * 1024,
    privateBytes: (metric.memory.privateBytes ?? 0) * 1024
  }))

  const databasePath = getDatabasePath()
  let databaseSizeBytes = 0

  for (const path of [databasePath, `${databasePath}-wal`, `${databasePath}-shm`]) {
    try {
      databaseSizeBytes += statSync(path).size
    } catch {
      // Le fichier peut ne pas encore exister (WAL/SHM).
    }
  }

  const mqttInfo = mqtt.getDiagnostics(Boolean(findMosquitto()), broker.isManaged())

  return {
    timestamp: Date.now(),
    uptimeSeconds: process.uptime(),
    cpuPercent: cpu.percentCPUUsage,
    memory: {
      workingSetBytes: memory.residentSet * 1024,
      privateBytes: memory.private * 1024,
      sharedBytes: memory.shared * 1024
    },
    processes,
    databasePath,
    databaseSizeBytes,
    mqttStatus: mqttInfo.status,
    mqtt: mqttInfo
  }
}
