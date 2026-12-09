#!/usr/bin/env node
import mqtt from 'mqtt'
import { randomBytes } from 'node:crypto'

function parseArgs(argv) {
  const options = {
    url: 'mqtt://127.0.0.1:1883',
    devices: 10,
    durationSeconds: 3600,
    intervalMs: 1000
  }
  for (let index = 0; index < argv.length; index += 2) {
    const key = argv[index]
    const value = argv[index + 1]
    if (!key?.startsWith('--') || !value || value.startsWith('--')) {
      throw new Error(`Argument invalide près de ${key ?? ''}`)
    }
    if (key === '--url') options.url = value
    else if (key === '--devices') options.devices = Number(value)
    else if (key === '--duration-seconds') options.durationSeconds = Number(value)
    else if (key === '--interval-ms') options.intervalMs = Number(value)
    else throw new Error(`Option inconnue : ${key}`)
  }
  if (!Number.isInteger(options.devices) || options.devices < 1 || options.devices > 100) {
    throw new Error('--devices doit être compris entre 1 et 100.')
  }
  if (
    !Number.isInteger(options.durationSeconds) ||
    options.durationSeconds < 1 ||
    options.durationSeconds > 86_400
  ) {
    throw new Error('--duration-seconds doit être compris entre 1 et 86400.')
  }
  if (
    !Number.isInteger(options.intervalMs) ||
    options.intervalMs < 250 ||
    options.intervalMs > 3600_000
  ) {
    throw new Error('--interval-ms doit être compris entre 250 et 3600000.')
  }
  const url = new URL(options.url)
  if (!['mqtt:', 'mqtts:'].includes(url.protocol)) throw new Error('URL MQTT invalide.')
  return options
}

function delay(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds))
}

async function connectDevice(url, username, password, id) {
  const client = mqtt.connect(url, {
    username,
    password,
    clientId: id,
    clean: true,
    connectTimeout: 10_000,
    reconnectPeriod: 2_000,
    queueQoSZero: false,
    will: {
      topic: `nexus/v1/${id}/state`,
      payload: JSON.stringify({ schema: 1, online: false, reason: 'load-test', ts: Date.now() }),
      qos: 1,
      retain: true
    }
  })
  await new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => finish(new Error(`Délai de connexion dépassé pour ${id}.`)),
      12_000
    )
    const finish = (error) => {
      clearTimeout(timer)
      client.removeListener('connect', onConnect)
      client.removeListener('error', onError)
      if (error) {
        client.end(true)
        reject(error)
      } else resolve()
    }
    const onConnect = () => finish()
    const onError = (error) => finish(error)
    client.once('connect', onConnect)
    client.once('error', onError)
  })
  return client
}

let options
try {
  options = parseArgs(process.argv.slice(2))
  if (!process.env.NEXUS_MQTT_USERNAME || !process.env.NEXUS_MQTT_PASSWORD) {
    throw new Error('Définis NEXUS_MQTT_USERNAME et NEXUS_MQTT_PASSWORD dans l’environnement.')
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Arguments invalides.')
  process.exit(2)
}

const username = process.env.NEXUS_MQTT_USERNAME
const password = process.env.NEXUS_MQTT_PASSWORD
const runId = randomBytes(3).toString('hex')
const clients = []
const statistics = { published: 0, errors: 0, samples: [] }
let stopping = false
let sequence = 0

async function stop() {
  if (stopping) return
  stopping = true
  await Promise.all(clients.map((client) => client.endAsync(true).catch(() => undefined)))
}

process.once('SIGINT', () => void stop())
process.once('SIGTERM', () => void stop())

try {
  for (let index = 0; index < options.devices; index += 1) {
    const id = `nexus-load-${runId}-${String(index + 1).padStart(3, '0')}`
    clients.push(await connectDevice(options.url, username, password, id))
  }
  const baseTopics = clients.map((_, index) => {
    const id = `nexus-load-${runId}-${String(index + 1).padStart(3, '0')}`
    return `nexus/v1/${id}`
  })
  await Promise.all(
    clients.map((client, index) =>
      client.publishAsync(
        `${baseTopics[index]}/state`,
        JSON.stringify({ schema: 1, online: true, model: 'NEXUS-Load-Test', ts: Date.now() }),
        { qos: 1, retain: true }
      )
    )
  )

  const startedAt = Date.now()
  const endAt = startedAt + options.durationSeconds * 1000
  let nextReportAt = startedAt + 60_000
  console.log(
    `Charge lancée : ${options.devices} appareils, 1 message/appareil/${options.intervalMs} ms, ${options.durationSeconds} s. IDs: ${baseTopics.map((topic) => topic.split('/')[2]).join(', ')}`
  )

  while (!stopping && Date.now() < endAt) {
    const tickAt = Date.now()
    sequence += 1
    const results = await Promise.allSettled(
      clients.map((client, index) =>
        client.publishAsync(
          `${baseTopics[index]}/telemetry`,
          JSON.stringify({
            schema: 1,
            ts: tickAt,
            seq: sequence,
            values: { temperature: 20 + (sequence % 10), humidity: 45 + (sequence % 20) }
          }),
          { qos: 0, retain: false }
        )
      )
    )
    for (const result of results) {
      if (result.status === 'fulfilled') statistics.published += 1
      else statistics.errors += 1
    }
    statistics.samples.push({
      elapsedSeconds: Math.floor((Date.now() - startedAt) / 1000),
      published: statistics.published,
      errors: statistics.errors,
      connected: clients.filter((client) => client.connected).length
    })
    if (Date.now() >= nextReportAt) {
      console.log(JSON.stringify(statistics.samples.at(-1)))
      nextReportAt += 60_000
    }
    const remaining = endAt - Date.now()
    if (remaining > 0) await delay(Math.min(options.intervalMs, remaining))
  }

  const summary = {
    url: options.url,
    devices: options.devices,
    intervalMs: options.intervalMs,
    requestedDurationSeconds: options.durationSeconds,
    actualDurationSeconds: Number(((Date.now() - startedAt) / 1000).toFixed(1)),
    expectedMessages: sequence * options.devices,
    published: statistics.published,
    errors: statistics.errors,
    lastConnectedClients: clients.filter((client) => client.connected).length,
    samples: statistics.samples
  }
  console.log(`Résultat : ${JSON.stringify(summary)}`)
  if (!stopping && (statistics.errors > 0 || summary.lastConnectedClients !== options.devices)) {
    process.exitCode = 1
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Le test de charge MQTT a échoué.')
  process.exitCode = 1
} finally {
  await stop()
}
