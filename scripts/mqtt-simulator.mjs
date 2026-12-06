#!/usr/bin/env node
import mqtt from 'mqtt'

function readArgs(argv) {
  const options = {
    url: 'mqtt://127.0.0.1:1883',
    id: 'nexus-simulator-01',
    username: process.env.NEXUS_MQTT_USERNAME ?? '',
    interval: 5000
  }
  for (let index = 0; index < argv.length; index += 1) {
    const key = argv[index]
    const value = argv[index + 1]
    if (!key?.startsWith('--') || !value || value.startsWith('--'))
      throw new Error(`Argument invalide près de ${key ?? ''}`)
    index += 1
    if (key === '--url') options.url = value
    else if (key === '--id') options.id = value
    else if (key === '--username') options.username = value
    else if (key === '--interval') options.interval = Number(value)
    else throw new Error(`Option inconnue : ${key}`)
  }
  if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(options.id))
    throw new Error('Identifiant appareil invalide.')
  if (!Number.isInteger(options.interval) || options.interval < 1000 || options.interval > 3600000)
    throw new Error('Intervalle invalide (1000 à 3600000 ms).')
  return options
}

function readHiddenPassword() {
  if (!process.stdin.isTTY || !process.stdin.setRawMode) {
    return Promise.reject(
      new Error('Définis NEXUS_MQTT_PASSWORD pour une session sans terminal interactif.')
    )
  }
  return new Promise((resolve, reject) => {
    const input = process.stdin
    process.stdout.write('Mot de passe MQTT (saisie masquée) : ')
    input.setRawMode(true)
    input.resume()
    let password = ''
    const finish = (error) => {
      input.removeListener('data', onData)
      input.setRawMode(false)
      input.pause()
      process.stdout.write('\n')
      if (error) reject(error)
      else resolve(password)
    }
    const onData = (chunk) => {
      for (const character of chunk.toString('utf8')) {
        if (character === '\u0003') return finish(new Error('Saisie annulée.'))
        if (character === '\r' || character === '\n') return finish()
        if (character === '\u007f' || character === '\b') password = password.slice(0, -1)
        else password += character
      }
    }
    input.on('data', onData)
  })
}

let options
try {
  options = readArgs(process.argv.slice(2))
  options.password = process.env.NEXUS_MQTT_PASSWORD || (await readHiddenPassword())
  if (!options.username) throw new Error('Utilise --username ou définis NEXUS_MQTT_USERNAME.')
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Arguments invalides.')
  process.exitCode = 2
  process.exit()
}

const id = options.id
const prefix = `nexus/v1/${id}`
const client = mqtt.connect(options.url, {
  username: options.username,
  password: options.password,
  // Le clientId doit être identique au deviceId du topic pour les ACL %c.
  clientId: id,
  connectTimeout: 10000,
  reconnectPeriod: 2000,
  will: {
    topic: `${prefix}/state`,
    payload: JSON.stringify({ schema: 1, online: false, reason: 'lwt', ts: Date.now() }),
    qos: 1,
    retain: true
  }
})

let sequence = 0
let timer
let stopping = false
let reportInterval = options.interval
let temperatureOffset = 0
let humidityOffset = 0
let bootedAt = Date.now()

function startTelemetry() {
  if (timer) clearInterval(timer)
  timer = setInterval(() => {
    sequence += 1
    const rawTemperature = 20 + Math.sin(sequence / 5) * 2
    const rawHumidity = 45 + Math.cos(sequence / 7) * 6
    const temperature = Number((rawTemperature + temperatureOffset).toFixed(1))
    const humidity = Number(Math.max(0, Math.min(100, rawHumidity + humidityOffset)).toFixed(1))
    void client.publishAsync(
      `${prefix}/telemetry`,
      JSON.stringify({
        schema: 1,
        ts: Date.now(),
        seq: sequence,
        values: { temperature, humidity },
        meta: { rssi: -58, uptime: Math.floor((Date.now() - bootedAt) / 1000) }
      }),
      { qos: 0 }
    )
  }, reportInterval)
}

client.on('connect', async () => {
  console.log(`Simulateur connecté : ${id} (${options.url})`)
  try {
    await client.subscribeAsync(`${prefix}/command`, { qos: 1 })
    await client.subscribeAsync(`${prefix}/config`, { qos: 1 })
    await client.publishAsync(
      `${prefix}/state`,
      JSON.stringify({
        schema: 1,
        online: true,
        model: 'NEXUS-Simulator',
        fw: '1.0.0',
        ts: Date.now()
      }),
      { qos: 1, retain: true }
    )
    startTelemetry()
  } catch (error) {
    console.error(
      'Échec de l’initialisation du simulateur.',
      error instanceof Error ? error.message : ''
    )
  }
})

client.on('message', (topic, raw) => {
  try {
    const message = JSON.parse(raw.toString())
    if (topic === `${prefix}/command` && typeof message.id === 'string') {
      const args = message.args ?? {}
      let ok = true
      let result = {}
      let error = null
      if (message.cmd === 'restart') {
        sequence = 0
        bootedAt = Date.now()
        startTelemetry()
        result = { restarted: true, simulated: true }
      } else if (message.cmd === 'set_interval') {
        const seconds = args.seconds ?? args.value
        if (!Number.isInteger(seconds) || seconds < 1 || seconds > 3600) {
          ok = false
          error = 'intervalle_invalide_1_3600_secondes'
        } else {
          reportInterval = seconds * 1000
          startTelemetry()
          result = { intervalSeconds: seconds }
        }
      } else {
        ok = false
        error = 'commande_non_prise_en_charge_par_le_simulateur'
      }
      const ack = {
        schema: 1,
        id: message.id,
        ok,
        result: ok ? result : null,
        error,
        ts: Date.now()
      }
      void client.publishAsync(`${prefix}/command/ack`, JSON.stringify(ack), { qos: 1 })
      console.log(
        ok
          ? `Commande acquittée : ${String(message.cmd)}${message.cmd === 'set_interval' ? ` · ${reportInterval / 1000} s` : ''}`
          : `Commande refusée : ${String(message.cmd ?? 'inconnue')} · ${error}`
      )
    } else if (topic === `${prefix}/config`) {
      const settings = message.settings ?? {}
      const nextInterval = settings.report_interval_seconds ?? reportInterval / 1000
      const nextTemperatureOffset = settings.temperature_offset_c ?? temperatureOffset
      const nextHumidityOffset = settings.humidity_offset_pct ?? humidityOffset
      const valid =
        Number.isInteger(nextInterval) && nextInterval >= 1 && nextInterval <= 3600 &&
        Number.isFinite(nextTemperatureOffset) && nextTemperatureOffset >= -50 && nextTemperatureOffset <= 50 &&
        Number.isFinite(nextHumidityOffset) && nextHumidityOffset >= -100 && nextHumidityOffset <= 100
      if (valid) {
        reportInterval = nextInterval * 1000
        temperatureOffset = nextTemperatureOffset
        humidityOffset = nextHumidityOffset
        startTelemetry()
      }
      const state = {
        schema: 1,
        revision: message.revision,
        settings,
        applied: valid,
        ...(valid ? {} : { error: 'invalid_configuration' }),
        ts: Date.now()
      }
      void client.publishAsync(`${prefix}/config/state`, JSON.stringify(state), {
        qos: 1,
        retain: true
      })
      console.log(
        valid
          ? `Configuration appliquée : révision ${String(message.revision ?? '?')} · mesures toutes les ${reportInterval / 1000} s · température ${temperatureOffset >= 0 ? '+' : ''}${temperatureOffset} °C · humidité ${humidityOffset >= 0 ? '+' : ''}${humidityOffset} %`
          : `Configuration refusée : révision ${String(message.revision ?? '?')}`
      )
    }
  } catch {
    console.warn('Message de commande ou configuration invalide ignoré.')
  }
})

client.on('error', (error) => console.error('Erreur MQTT :', error.message))

async function shutdown() {
  if (stopping) return
  stopping = true
  if (timer) clearInterval(timer)
  if (client.connected) {
    try {
      await client.publishAsync(
        `${prefix}/state`,
        JSON.stringify({ schema: 1, online: false, reason: 'shutdown', ts: Date.now() }),
        { qos: 1, retain: true }
      )
    } catch {
      /* Le LWT du broker couvre une coupure pendant l’arrêt. */
    }
  }
  await client.endAsync()
  process.exit(0)
}

process.once('SIGINT', () => void shutdown())
process.once('SIGTERM', () => void shutdown())
