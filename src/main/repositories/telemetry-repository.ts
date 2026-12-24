import type { NexusDatabase } from '../db/database'
import type { TelemetryPoint } from '@shared/types/ipc'

interface TelemetryRow {
  metric_key: string
  recorded_at: number
  value: number
}

export class TelemetryRepository {
  interval = 0
  private last = new Map<string, number>()
  constructor(private readonly db: NexusDatabase) {}

  record(deviceId: string, recordedAt: number, values: Record<string, number>): void {
    const insert = (): void => {
      for (const [metricKey, value] of Object.entries(values)) {
        const key = deviceId + ':' + metricKey
        if (
          this.interval > 0 &&
          recordedAt - (this.last.get(key) ?? -Infinity) < this.interval * 1000
        )
          continue
        if (this.interval > 0) this.last.set(key, recordedAt)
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

  maintain(now: number, telemetryRetentionDays: number, alertRetentionDays: number): void {
    this.db.transaction(() => {
      const minuteCutoff = now - 60 * 60 * 1000
      this.db.run(
        `INSERT INTO telemetry_1m (device_id, metric_key, bucket_at, avg_value, min_value, max_value, samples)
         SELECT device_id, metric_key, CAST(recorded_at / 60000 AS INTEGER) * 60000,
                AVG(value), MIN(value), MAX(value), COUNT(*)
         FROM telemetry_history WHERE recorded_at < ?
         GROUP BY device_id, metric_key, CAST(recorded_at / 60000 AS INTEGER)
         ON CONFLICT(device_id, metric_key, bucket_at) DO UPDATE SET
           avg_value = excluded.avg_value, min_value = excluded.min_value,
           max_value = excluded.max_value, samples = excluded.samples`,
        minuteCutoff
      )
      const hourCutoff = now - 30 * 24 * 60 * 60 * 1000
      this.db.run(
        `INSERT INTO telemetry_1h (device_id, metric_key, bucket_at, avg_value, min_value, max_value, samples)
         SELECT device_id, metric_key, CAST(bucket_at / 3600000 AS INTEGER) * 3600000,
                SUM(avg_value * samples) / SUM(samples), MIN(min_value), MAX(max_value), SUM(samples)
         FROM telemetry_1m WHERE bucket_at < ?
         GROUP BY device_id, metric_key, CAST(bucket_at / 3600000 AS INTEGER)
         ON CONFLICT(device_id, metric_key, bucket_at) DO UPDATE SET
           avg_value = excluded.avg_value, min_value = excluded.min_value,
           max_value = excluded.max_value, samples = excluded.samples`,
        hourCutoff
      )
      this.db.run(
        'DELETE FROM telemetry_history WHERE recorded_at < ?',
        now - telemetryRetentionDays * 86400000
      )
      this.db.run(
        'DELETE FROM telemetry_1m WHERE bucket_at < ?',
        now - telemetryRetentionDays * 86400000
      )
      this.db.run(
        'DELETE FROM telemetry_1h WHERE bucket_at < ?',
        now - telemetryRetentionDays * 86400000
      )
      const alertsBefore = now - alertRetentionDays * 86400000
      this.db.run(
        'DELETE FROM alert_events WHERE resolved_at IS NOT NULL AND resolved_at < ?',
        alertsBefore
      )
      this.db.run('DELETE FROM rule_executions WHERE created_at < ?', alertsBefore)
      this.db.run('DELETE FROM notifications WHERE created_at < ?', alertsBefore)
    })
  }

  csvRows(
    deviceId: string,
    offset: number,
    limit: number
  ): Array<{ metric_key: string; value: number; recorded_at: number }> {
    return this.db.all<{ metric_key: string; value: number; recorded_at: number }>(
      `SELECT metric_key, value, recorded_at FROM telemetry_history
       WHERE device_id = ? ORDER BY recorded_at, metric_key LIMIT ? OFFSET ?`,
      deviceId,
      limit,
      offset
    )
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
