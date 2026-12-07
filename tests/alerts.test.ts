import { describe, expect, it, vi } from 'vitest'
import { NexusDatabase } from '../src/main/db/database'
import { AlertRepository } from '../src/main/repositories/alert-repository'
import { DeviceRepository } from '../src/main/repositories/device-repository'
import { AlertService } from '../src/main/services/alert-service'

function setup(): {
  db: NexusDatabase
  alerts: AlertRepository
  service: AlertService
  deviceId: string
} {
  const db = new NexusDatabase(':memory:')
  const devices = new DeviceRepository(db)
  const alerts = new AlertRepository(db)
  const service = new AlertService(alerts, devices)
  const device = devices.create({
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
  return { db, alerts, service, deviceId: device.id }
}

describe('alertes de seuil', () => {
  it('crée un événement au franchissement puis le résout au retour', () => {
    const { db, alerts, service, deviceId } = setup()
    const listener = vi.fn()
    service.onEvent(listener)

    const rule = service.createRule({
      deviceId,
      metricKey: 'temperature',
      operator: 'gt',
      threshold: 30,
      enabled: true
    })
    expect(service.listRules(deviceId)).toHaveLength(1)

    service.handleTelemetry({ deviceId, values: { temperature: 31.2 }, receivedAt: 1000 })
    const active = alerts.listEvents({ deviceId, activeOnly: true })
    expect(active).toHaveLength(1)
    expect(active[0]).toMatchObject({ ruleId: rule.id, value: 31.2, resolvedAt: null })
    expect(listener).toHaveBeenCalledTimes(1)
    expect(listener.mock.calls[0][0].type).toBe('triggered')

    // Une valeur toujours au-dessus du seuil ne crée pas de doublon.
    service.handleTelemetry({ deviceId, values: { temperature: 33 }, receivedAt: 2000 })
    expect(alerts.listEvents({ deviceId })).toHaveLength(1)
    expect(listener).toHaveBeenCalledTimes(1)

    service.handleTelemetry({ deviceId, values: { temperature: 24 }, receivedAt: 3000 })
    const all = alerts.listEvents({ deviceId })
    expect(all).toHaveLength(1)
    expect(all[0].resolvedAt).toBe(3000)
    expect(alerts.listEvents({ deviceId, activeOnly: true })).toHaveLength(0)
    expect(listener).toHaveBeenCalledTimes(2)
    expect(listener.mock.calls[1][0].type).toBe('resolved')
    db.close()
  })

  it('ignore les mesures absentes et les règles désactivées', () => {
    const { db, alerts, service, deviceId } = setup()
    service.createRule({
      deviceId,
      metricKey: 'humidity',
      operator: 'lt',
      threshold: 20,
      enabled: true
    })
    const disabled = service.createRule({
      deviceId,
      metricKey: 'temperature',
      operator: 'gt',
      threshold: 10,
      enabled: false
    })
    service.updateRule(disabled.id, { enabled: false })

    service.handleTelemetry({ deviceId, values: { temperature: 25 }, receivedAt: 1000 })
    service.handleTelemetry({ deviceId, values: { humidity: 15 }, receivedAt: 2000 })
    const events = alerts.listEvents({ deviceId })
    expect(events).toHaveLength(1)
    expect(events[0].metricKey).toBe('humidity')
    db.close()
  })

  it('restaure une alerte active après redémarrage du service', () => {
    const { db, alerts, service, deviceId } = setup()
    service.createRule({
      deviceId,
      metricKey: 'temperature',
      operator: 'gte',
      threshold: 28,
      enabled: true
    })
    service.handleTelemetry({ deviceId, values: { temperature: 28 }, receivedAt: 1000 })

    const restarted = new AlertService(alerts, new DeviceRepository(db))
    restarted.handleTelemetry({ deviceId, values: { temperature: 29 }, receivedAt: 2000 })
    expect(alerts.listEvents({ deviceId })).toHaveLength(1)
    db.close()
  })

  it('résout l’alerte active quand la règle est désactivée ou modifiée', () => {
    const { db, alerts, service, deviceId } = setup()
    const rule = service.createRule({
      deviceId,
      metricKey: 'temperature',
      operator: 'gt',
      threshold: 30,
      enabled: true
    })
    service.handleTelemetry({ deviceId, values: { temperature: 35 }, receivedAt: 1000 })
    expect(alerts.listEvents({ deviceId, activeOnly: true })).toHaveLength(1)

    service.updateRule(rule.id, { threshold: 40 })
    expect(alerts.listEvents({ deviceId, activeOnly: true })).toHaveLength(0)

    service.handleTelemetry({ deviceId, values: { temperature: 45 }, receivedAt: 2000 })
    expect(alerts.listEvents({ deviceId, activeOnly: true })).toHaveLength(1)
    service.updateRule(rule.id, { enabled: false })
    expect(alerts.listEvents({ deviceId, activeOnly: true })).toHaveLength(0)
    db.close()
  })

  it('supprime les événements avec la règle', () => {
    const { db, alerts, service, deviceId } = setup()
    const rule = service.createRule({
      deviceId,
      metricKey: 'temperature',
      operator: 'gt',
      threshold: 30,
      enabled: true
    })
    service.handleTelemetry({ deviceId, values: { temperature: 31 }, receivedAt: 1000 })
    expect(alerts.listEvents({ deviceId })).toHaveLength(1)

    service.deleteRule(rule.id)
    expect(alerts.listRules(deviceId)).toHaveLength(0)
    expect(alerts.listEvents({ deviceId })).toHaveLength(0)
    db.close()
  })
})
