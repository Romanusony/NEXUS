import { describe, expect, it } from 'vitest'
import {
  mqttCommandSchema,
  mqttConnectionSchema,
  mqttDeviceConfigSchema,
  mqttPayloadSchemas
} from '../src/shared/schemas/mqtt'
import { MqttMessageGuard } from '../src/main/services/mqtt-message-guard'

describe('configuration MQTT locale', () => {
  it('accepte les brokers privés et le chiffrement TLS', () => {
    expect(
      mqttConnectionSchema.safeParse({
        brokerUrl: 'mqtt://192.168.1.20:1883',
        username: 'nexus',
        password: 'secret'
      }).success
    ).toBe(true)
    expect(
      mqttConnectionSchema.safeParse({
        brokerUrl: 'mqtts://broker.local:8883',
        username: 'nexus',
        password: 'secret'
      }).success
    ).toBe(true)
  })

  it('refuse les brokers publics et les secrets intégrés à l’URL', () => {
    for (const brokerUrl of [
      'mqtt://example.com:1883',
      'mqtt://192.168.1.20:1883/nexus',
      'mqtt://nexus:secret@192.168.1.20:1883'
    ]) {
      expect(
        mqttConnectionSchema.safeParse({ brokerUrl, username: 'nexus', password: 'secret' }).success
      ).toBe(false)
    }
  })
})

describe('payloads MQTT', () => {
  it('valide une configuration bornée pour un appareil', () => {
    expect(
      mqttDeviceConfigSchema.safeParse({
        deviceId: 'esp32-salon',
        settings: { report_interval: 30, led_enabled: true, mode: 'eco' }
      }).success
    ).toBe(true)
    expect(
      mqttDeviceConfigSchema.safeParse({
        deviceId: 'esp32-salon',
        settings: { report_interval: Number.POSITIVE_INFINITY }
      }).success
    ).toBe(false)
  })

  it('valide une télémétrie versionnée avec des nombres finis', () => {
    expect(
      mqttPayloadSchemas.telemetry.safeParse({
        schema: 1,
        ts: Date.now(),
        seq: 2,
        values: { temperature: 21.5, humidity: 45 },
        meta: { rssi: -60 }
      }).success
    ).toBe(true)
    expect(
      mqttPayloadSchemas.telemetry.safeParse({ schema: 1, values: { temperature: Number.NaN } })
        .success
    ).toBe(false)
    expect(mqttPayloadSchemas.telemetry.safeParse({ schema: 2, values: {} }).success).toBe(false)
  })

  it('valide l’état, l’événement et l’acquittement', () => {
    expect(
      mqttPayloadSchemas.state.safeParse({ schema: 1, online: false, reason: 'lwt' }).success
    ).toBe(true)
    expect(mqttPayloadSchemas.event.safeParse({ schema: 1, type: 'alert', data: {} }).success).toBe(
      true
    )
    expect(
      mqttPayloadSchemas.ack.safeParse({
        schema: 1,
        id: '550e8400-e29b-41d4-a716-446655440000',
        ok: true
      }).success
    ).toBe(true)
  })

  it('valide les commandes déclarées et refuse les identifiants de topic invalides', () => {
    expect(
      mqttCommandSchema.safeParse({ deviceId: 'esp32-salon', command: 'restart', args: {} }).success
    ).toBe(true)
    expect(
      mqttCommandSchema.safeParse({ deviceId: '../other', command: 'restart', args: {} }).success
    ).toBe(false)
  })
})

describe('garde-fous runtime MQTT', () => {
  it('rejette le JSON malformé, les payloads trop grands et les clés dangereuses', () => {
    const guard = new MqttMessageGuard()
    expect(() => guard.parse(Buffer.from('{'))).toThrow()
    expect(() => guard.parse(Buffer.alloc(64 * 1024 + 1))).toThrow('Payload trop volumineux')
    expect(() => guard.parse(Buffer.from('{"__proto__":{"polluted":true}}'))).toThrow(
      'Clé JSON interdite'
    )
  })

  it('limite à 20 messages par appareil et par seconde', () => {
    const guard = new MqttMessageGuard()
    for (let count = 0; count < 20; count += 1) {
      expect(guard.allow('sensor-a', 10_000)).toBe(true)
    }
    expect(guard.allow('sensor-a', 10_000)).toBe(false)
    expect(guard.allow('sensor-a', 11_000)).toBe(true)
    expect(guard.allow('sensor-b', 10_000)).toBe(true)
  })
})
