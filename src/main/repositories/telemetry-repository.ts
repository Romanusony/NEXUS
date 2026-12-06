import type { NexusDatabase } from '../db/database'
import type { TelemetryPoint } from '@shared/types/ipc'

interface TelemetryRow {
  metric_key: string
  recorded_at: number
  value: number
}

export class TelemetryRepository {
  constructor(private readonly db: NexusDatabase) {}

  record(deviceId: string, recordedAt: number, values: Record<string, number>): void {
    const insert = (): void => {
      for (const [metricKey, value] of Object.entries(values)) {
        this.db.run(
          `INSERT INTO telemetry_history (device_id, metric_key, value, recorded_at)
           VALUES (?, ?, ?, ?)
           ON CONFLICT(device_id, metric_key, recorded_at)
           DO UPDATE SET value = excluded.value`,
          deviceId,
          metricKey,
          value,
          recordedAt
        )
      }
    }
    this.db.transaction(insert)
  }

  list(deviceId: string, hours: 6 | 24 | 168): TelemetryPoint[] {
    const now = Date.now()
    const start = now - hours * 60 * 60 * 1000
    const bucketMs = hours === 6 ? 60_000 : hours === 24 ? 300_000 : 1_800_000
    return this.db
      .all<TelemetryRow>(
        `SELECT metric_key,
                CAST(recorded_at / ? AS INTEGER) * ? AS recorded_at,
                AVG(value) AS value
         FROM telemetry_history
         WHERE device_id = ? AND recorded_at >= ?
         GROUP BY metric_key, CAST(recorded_at / ? AS INTEGER)
         ORDER BY recorded_at ASC`,
        bucketMs,
        bucketMs,
        deviceId,
        start,
        bucketMs
      )
      .map((row) => ({
        metricKey: row.metric_key,
        recordedAt: row.recorded_at,
        value: row.value
      }))
  }
}
