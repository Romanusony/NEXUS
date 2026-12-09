import { describe, expect, it } from 'vitest'
import { NexusDatabase } from '../src/main/db/database'
import { DeviceRepository } from '../src/main/repositories/device-repository'
import { TelemetryRepository } from '../src/main/repositories/telemetry-repository'

describe('rétention et agrégation de télémétrie', () => {
  it('compacte les anciennes mesures et supprime les données expirées', () => {
    const db = new NexusDatabase(':memory:')
    const device = new DeviceRepository(db).create({
      projectId: null,
      name: 'Station test',
      transport: 'mqtt',
      mqttClientId: 'station-test',
      serialPort: null,
      serialBaud: null,
      ip: null,
      mac: null,
      model: null,
      firmware: null
    })
    const telemetry = new TelemetryRepository(db)
    const now = 1_800_000_000_000
    const old = now - 45 * 86_400_000
    const expired = now - 90 * 86_400_000
    const recent = now - 2 * 86_400_000
    telemetry.record(device.id, expired, { temperature: 10 })
    telemetry.record(device.id, old, { temperature: 20 })
    telemetry.record(device.id, old + 10_000, { temperature: 22 })
    telemetry.record(device.id, recent, { temperature: 18 })

    telemetry.maintain(now, 60, 90)

    expect(
      db.get<{ count: number }>('SELECT COUNT(*) AS count FROM telemetry_history')?.count
    ).toBe(3)
    expect(
      db.get<{ count: number }>(
        'SELECT COUNT(*) AS count FROM telemetry_history WHERE recorded_at = ?',
        expired
      )?.count
    ).toBe(0)
    expect(
      db.get<{ avg_value: number; samples: number }>(
        'SELECT avg_value, samples FROM telemetry_1h WHERE avg_value = 21'
      )
    ).toMatchObject({ avg_value: 21, samples: 2 })
    expect(
      db.get<{ avg_value: number; samples: number }>(
        'SELECT avg_value, samples FROM telemetry_1m WHERE samples = 2'
      )
    ).toMatchObject({ avg_value: 21, samples: 2 })
    db.close()
  })

  it('agrège un lot de 5 000 mesures sans perdre d’échantillons', () => {
    const db = new NexusDatabase(':memory:')
    const device = new DeviceRepository(db).create({
      projectId: null,
      name: 'Charge',
      transport: 'mqtt',
      mqttClientId: 'charge-test',
      serialPort: null,
      serialBaud: null,
      ip: null,
      mac: null,
      model: null,
      firmware: null
    })
    const telemetry = new TelemetryRepository(db)
    const now = 1_800_000_000_000
    for (let index = 0; index < 5_000; index++) {
      telemetry.record(device.id, now - 86_400_000 + index * 1000, {
        temperature: 20 + (index % 10)
      })
    }
    telemetry.maintain(now, 30, 90)
    const aggregate = db.get<{ samples: number }>(
      'SELECT SUM(samples) AS samples FROM telemetry_1m'
    )
    expect(aggregate?.samples).toBe(5_000)
    db.close()
  })

  it('persiste 36 000 messages simulés de 10 appareils sur une heure', () => {
    const db = new NexusDatabase(':memory:')
    const devices = new DeviceRepository(db)
    const telemetry = new TelemetryRepository(db)
    const ids = Array.from(
      { length: 10 },
      (_, index) =>
        devices.create({
          projectId: null,
          name: `Charge ${index + 1}`,
          transport: 'mqtt',
          mqttClientId: `charge-${index + 1}`,
          serialPort: null,
          serialBaud: null,
          ip: null,
          mac: null,
          model: null,
          firmware: null
        }).id
    )
    const start = 1_800_000_000_000
    const began = performance.now()

    for (let second = 0; second < 3600; second += 1) {
      const timestamp = start + second * 1000
      for (const id of ids) {
        telemetry.record(id, timestamp, {
          temperature: 20 + (second % 10),
          humidity: 45 + (second % 20)
        })
      }
    }

    const elapsedMs = performance.now() - began
    const totals = db.get<{ messages: number; samples: number }>(
      `SELECT COUNT(DISTINCT recorded_at || ':' || device_id) AS messages,
              COUNT(*) AS samples FROM telemetry_history`
    )
    expect(totals).toEqual({ messages: 36_000, samples: 72_000 })
    expect(elapsedMs).toBeLessThan(60_000)
    db.close()
  }, 70_000)
})
