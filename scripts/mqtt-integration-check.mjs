#!/usr/bin/env node
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:net'
import { delimiter, dirname, join, resolve, sep } from 'node:path'
import { randomUUID } from 'node:crypto'
import mqtt from 'mqtt'

function findMosquitto() {
  const candidates = [
    ...(process.env.PATH ?? '')
      .split(delimiter)
      .filter(Boolean)
      .map((folder) => join(folder, 'mosquitto.exe')),
    join(process.env.ProgramFiles ?? 'C:\\Program Files', 'mosquitto', 'mosquitto.exe'),
    join(
      process.env['ProgramFiles(x86)'] ?? 'C:\\Program Files (x86)',
      'mosquitto',
      'mosquitto.exe'
    )
  ]
  return candidates.find((candidate) => existsSync(candidate)) ?? null
}

function runPasswordTool(executable, args, password) {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(executable, args, { windowsHide: true, stdio: ['pipe', 'ignore', 'pipe'] })
    let stderr = ''
    child.stderr.on('data', (chunk) => {
      stderr = (stderr + chunk.toString()).slice(-1000)
    })
    child.once('error', reject)
    child.once('close', (code) =>
      code === 0 ? resolvePromise() : reject(new Error(stderr || 'mosquitto_passwd a échoué.'))
    )
    child.stdin.end(`${password}\n${password}\n`)
  })
}

function reservePort() {
  return new Promise((resolvePromise, reject) => {
    const server = createServer()
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const address = server.address()
      if (!address || typeof address === 'string')
        return reject(new Error('Port de test indisponible.'))
      const port = address.port
      server.close((error) => (error ? reject(error) : resolvePromise(port)))
    })
  })
}

function connectClient(url, username, password, extraOptions = {}) {
  return new Promise((resolvePromise, reject) => {
    const client = mqtt.connect(url, {
      username,
      password,
      clientId: `nexus-check-${username}`,
      connectTimeout: 5000,
      reconnectPeriod: 0,
      ...extraOptions
    })
    client.on('error', () => undefined)
    const timer = setTimeout(() => finish(new Error('Timeout de connexion MQTT.')), 6000)
    const finish = (error) => {
      clearTimeout(timer)
      client.removeListener('connect', onConnect)
      client.removeListener('error', onError)
      if (error) {
        client.end(true)
        reject(error)
      } else resolvePromise(client)
    }
    const onConnect = () => finish()
    const onError = (error) => finish(error)
    client.once('connect', onConnect)
    client.once('error', onError)
  })
}

const executable = findMosquitto()
if (!executable) {
  console.error('Mosquitto est nécessaire pour ce contrôle d’intégration.')
  process.exitCode = 2
} else {
  const workspace = resolve(process.cwd())
  const directory = join(workspace, `.nexus-mqtt-integration-${process.pid}-${randomUUID()}`)
  await mkdir(directory)
  const passwordFile = join(directory, 'passwords')
  const aclFile = join(directory, 'acl')
  const configFile = join(directory, 'mosquitto.conf')
  const dataDirectory = join(directory, 'data')
  const appPassword = 'temporary-integration-app-password'
  const devicePassword = 'temporary-integration-device-password'
  const port = await reservePort()
  let broker = null
  const clients = []

  try {
    await runPasswordTool(
      join(dirname(executable), 'mosquitto_passwd.exe'),
      ['-H', 'sha512-pbkdf2', '-c', passwordFile, 'nexus'],
      appPassword
    )
    await runPasswordTool(
      join(dirname(executable), 'mosquitto_passwd.exe'),
      ['-H', 'sha512-pbkdf2', passwordFile, 'nexus-device'],
      devicePassword
    )
    const entries = await readFile(passwordFile, 'utf8')
    assert.match(entries, /^nexus:/m)
    assert.match(entries, /^nexus-device:/m)

    await writeFile(
      aclFile,
      'user nexus\ntopic readwrite nexus/v1/#\n\nuser nexus-device\n\npattern readwrite nexus/v1/%c/#\n',
      'utf8'
    )
    await mkdir(dataDirectory)
    const configPath = (path) => path.replaceAll('\\', '/')
    await writeFile(
      configFile,
      [
        'allow_anonymous false',
        `password_file ${configPath(passwordFile)}`,
        `acl_file ${configPath(aclFile)}`,
        `listener ${port} 127.0.0.1`,
        'persistence true',
        `persistence_location ${configPath(`${dataDirectory}/`)}`,
        'log_dest stdout',
        'log_type error'
      ].join('\n'),
      'utf8'
    )

    broker = spawn(executable, ['-c', configFile], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
    let brokerOutput = ''
    broker.stdout.on('data', (chunk) => { brokerOutput = (brokerOutput + chunk.toString()).slice(-2000) })
    broker.stderr.on('data', (chunk) => { brokerOutput = (brokerOutput + chunk.toString()).slice(-2000) })
    await new Promise((resolvePromise, reject) => {
      const deadline = Date.now() + 5000
      const poll = async () => {
        if (broker.exitCode !== null)
          return reject(new Error(`Mosquitto s’est arrêté (code ${broker.exitCode}) : ${brokerOutput.trim()}`))
        const socket = await new Promise((resolveSocket) => {
          const connection = createServer()
          connection.once('error', () => resolveSocket(false))
          connection.listen(port, '127.0.0.1', () => {
            connection.close(() => resolveSocket(true))
          })
        })
        if (!socket) return resolvePromise()
        if (Date.now() > deadline)
          return reject(new Error('Mosquitto ne démarre pas avec cette configuration.'))
        setTimeout(() => void poll(), 100)
      }
      void poll()
    })

    const url = `mqtt://127.0.0.1:${port}`
    const appClient = await connectClient(url, 'nexus', appPassword)
    clients.push(appClient)
    const ownTopic = 'nexus/v1/sensor-a/telemetry'
    await appClient.subscribeAsync(ownTopic, { qos: 1 })
    const received = new Promise((resolvePromise, reject) => {
      const timer = setTimeout(() => reject(new Error('Télémétrie autorisée non reçue.')), 2000)
      appClient.once('message', (topic, payload) => {
        clearTimeout(timer)
        resolvePromise({ topic, payload: payload.toString() })
      })
    })
    await appClient.publishAsync(
      ownTopic,
      JSON.stringify({ schema: 1, values: { temperature: 21.2 } }),
      { qos: 1 }
    )
    assert.deepEqual(await received, {
      topic: ownTopic,
      payload: JSON.stringify({ schema: 1, values: { temperature: 21.2 } })
    })

    const stateTopic = 'nexus/v1/sensor-a/state'
    const deviceClient = await connectClient(url, 'nexus-device', devicePassword, {
      clientId: 'sensor-a',
      will: {
        topic: stateTopic,
        payload: JSON.stringify({ schema: 1, online: false, reason: 'lwt', ts: Date.now() }),
        qos: 1,
        retain: true
      }
    })
    clients.push(deviceClient)
    const commandTopic = 'nexus/v1/sensor-a/command'
    const ackTopic = 'nexus/v1/sensor-a/command/ack'
    await deviceClient.subscribeAsync(commandTopic, { qos: 1 })
    await appClient.subscribeAsync(ackTopic, { qos: 1 })
    const commandId = randomUUID()
    const ackReceived = new Promise((resolvePromise, reject) => {
      const timer = setTimeout(() => reject(new Error('Le simulateur n’a pas acquitté la commande.')), 2000)
      const onAck = (topic, payload) => {
        if (topic !== ackTopic) return
        clearTimeout(timer)
        appClient.removeListener('message', onAck)
        resolvePromise(JSON.parse(payload.toString()))
      }
      appClient.on('message', onAck)
    })
    const onCommand = (topic, payload) => {
      if (topic !== commandTopic) return
      const command = JSON.parse(payload.toString())
      void deviceClient.publishAsync(ackTopic, JSON.stringify({ schema: 1, id: command.id, ok: true, result: {}, error: null, ts: Date.now() }), { qos: 1 })
    }
    deviceClient.on('message', onCommand)
    await appClient.publishAsync(commandTopic, JSON.stringify({ schema: 1, id: commandId, cmd: 'restart', args: {}, ts: Date.now() }), { qos: 1 })
    assert.equal((await ackReceived).id, commandId)

    const configTopic = 'nexus/v1/sensor-a/config'
    const configStateTopic = 'nexus/v1/sensor-a/config/state'
    await deviceClient.subscribeAsync(configTopic, { qos: 1 })
    await appClient.subscribeAsync(configStateTopic, { qos: 1 })
    const configApplied = new Promise((resolvePromise, reject) => {
      const timer = setTimeout(() => reject(new Error('La configuration n’a pas été confirmée.')), 2000)
      const onState = (topic, payload) => {
        if (topic !== configStateTopic) return
        const state = JSON.parse(payload.toString())
        if (state.revision !== 4 || !state.applied) return
        clearTimeout(timer)
        appClient.removeListener('message', onState)
        resolvePromise(state)
      }
      appClient.on('message', onState)
    })
    const onConfig = (topic, payload) => {
      if (topic !== configTopic) return
      const config = JSON.parse(payload.toString())
      void deviceClient.publishAsync(configStateTopic, JSON.stringify({
        schema: 1,
        revision: config.revision,
        settings: config.settings,
        applied: true,
        ts: Date.now()
      }), { qos: 1, retain: true })
    }
    deviceClient.on('message', onConfig)
    await appClient.publishAsync(configTopic, JSON.stringify({
      schema: 1,
      revision: 4,
      settings: { report_interval: 30 },
      ts: Date.now()
    }), { qos: 1, retain: true })
    assert.equal((await configApplied).revision, 4)
    deviceClient.removeListener('message', onConfig)

    const forbiddenTopic = 'nexus/v1/sensor-b/telemetry'
    await appClient.subscribeAsync(forbiddenTopic, { qos: 1 })
    const ownMessage = new Promise((resolvePromise, reject) => {
      const timer = setTimeout(() => reject(new Error('Le compte appareil ne peut pas publier sur ses topics.')), 2000)
      appClient.on('message', (topic, payload) => {
        if (topic !== ownTopic) return
        clearTimeout(timer)
        appClient.removeAllListeners('message')
        resolvePromise({ topic, payload: payload.toString() })
      })
    })
    await deviceClient.publishAsync(ownTopic, JSON.stringify({ schema: 1, values: { temperature: 22 } }), { qos: 1 })
    assert.deepEqual(await ownMessage, { topic: ownTopic, payload: JSON.stringify({ schema: 1, values: { temperature: 22 } }) })

    const forbiddenDelivery = new Promise((resolvePromise) => {
      appClient.on('message', (topic) => {
        if (topic === forbiddenTopic) resolvePromise(true)
      })
      setTimeout(() => resolvePromise(false), 500)
    })
    let forbiddenPublishRejected = false
    try {
      await deviceClient.publishAsync(forbiddenTopic, JSON.stringify({ schema: 1, values: { temperature: 99 } }), { qos: 1 })
    } catch {
      forbiddenPublishRejected = true
    }
    assert.ok(forbiddenPublishRejected || !(await forbiddenDelivery), 'un compte appareil ne doit pas publier sur les topics d’un autre appareil')
    await deviceClient.subscribeAsync(forbiddenTopic, { qos: 1 })
    const forbiddenRead = new Promise((resolvePromise) => {
      const onMessage = (topic) => {
        if (topic === forbiddenTopic) {
          deviceClient.removeListener('message', onMessage)
          resolvePromise(true)
        }
      }
      deviceClient.on('message', onMessage)
      setTimeout(() => {
        deviceClient.removeListener('message', onMessage)
        resolvePromise(false)
      }, 500)
    })
    await appClient.publishAsync(forbiddenTopic, JSON.stringify({ schema: 1, values: { temperature: 19 } }), { qos: 1 })
    assert.equal(await forbiddenRead, false, 'un compte appareil ne doit pas lire les topics d’un autre appareil')
    await appClient.subscribeAsync(stateTopic, { qos: 1 })
    const willReceived = new Promise((resolvePromise, reject) => {
      const timer = setTimeout(() => reject(new Error('Le broker n’a pas publié le LWT après une coupure brutale.')), 2000)
      const onState = (topic, payload) => {
        if (topic !== stateTopic) return
        const state = JSON.parse(payload.toString())
        if (!state.online && state.reason === 'lwt') {
          clearTimeout(timer)
          appClient.removeListener('message', onState)
          resolvePromise(state)
        }
      }
      appClient.on('message', onState)
    })
    await deviceClient.endAsync(true)
    assert.ok(!(await willReceived).online, 'le LWT doit marquer l’appareil hors ligne')

    appClient.options.reconnectPeriod = 500
    const disconnected = new Promise((resolvePromise, reject) => {
      const timer = setTimeout(() => reject(new Error('Le client n’a pas détecté la perte du broker.')), 3000)
      appClient.once('offline', () => {
        clearTimeout(timer)
        resolvePromise()
      })
    })
    broker.kill()
    await new Promise((resolvePromise) => broker.once('exit', resolvePromise))
    broker = null
    await disconnected

    broker = spawn(executable, ['-c', configFile], {
      windowsHide: true,
      stdio: ['ignore', 'ignore', 'ignore']
    })
    const reconnected = new Promise((resolvePromise, reject) => {
      const timer = setTimeout(() => reject(new Error('Le client ne s’est pas reconnecté au broker.')), 8000)
      appClient.once('connect', () => {
        clearTimeout(timer)
        resolvePromise()
      })
    })
    await reconnected
    assert.equal(appClient.connected, true)
    console.log(
      'MQTT integration check passed: authentification, ACL, télémétrie, commande/ACK, configuration, LWT et reconnexion.'
    )
  } catch (error) {
    console.error(
      error instanceof Error ? error.message : 'Le contrôle d’intégration MQTT a échoué.'
    )
    process.exitCode = 1
  } finally {
    await Promise.all(clients.map((client) => client.endAsync(true).catch(() => undefined)))
    if (broker && broker.exitCode === null) {
      broker.kill()
      await new Promise((resolvePromise) => broker.once('exit', resolvePromise))
    }
    const resolved = resolve(directory)
    const tempRoot = workspace
    assert.ok(
      resolved.startsWith(`${tempRoot}${sep}`),
      'nettoyage limité au répertoire temporaire généré'
    )
    await rm(resolved, { recursive: true, force: true })
  }
}
