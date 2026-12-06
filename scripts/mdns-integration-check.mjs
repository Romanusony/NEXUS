#!/usr/bin/env node
import assert from 'node:assert/strict'
import Bonjour from 'bonjour-service'
import { DeviceDiscoveryService } from '../src/main/services/device-discovery-service.ts'

const serviceId = `nexus-check-${process.pid}`
const discovery = new DeviceDiscoveryService()
const publisher = new Bonjour({}, (error) => {
  console.error(error instanceof Error ? error.message : 'Erreur mDNS de test.')
})

try {
  discovery.start()
  publisher.publish({
    name: serviceId,
    type: 'nexus',
    port: 1883,
    txt: { id: serviceId, type: 'generic-sensor', model: 'ESP32-test', fw: '0.1.0', proto: '1' }
  })

  const deadline = Date.now() + 10_000
  let candidate
  while (Date.now() < deadline) {
    candidate = discovery.list().candidates.find((item) => item.mqttClientId === serviceId)
    if (candidate) break
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  assert.ok(candidate, 'Le service _nexus._tcp publié localement doit être découvert.')
  assert.equal(candidate.name, serviceId)
  assert.equal(candidate.type, 'generic-sensor')
  assert.equal(candidate.model, 'ESP32-test')
  console.log('mDNS integration check passed: annonce _nexus._tcp découverte et lue.')
} finally {
  publisher.unpublishAll()
  publisher.destroy()
  discovery.stop()
}
