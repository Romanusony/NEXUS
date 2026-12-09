#!/usr/bin/env node
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { createServer, createConnection } from 'node:net'
import { delimiter, dirname, join, resolve, sep } from 'node:path'
import { tmpdir } from 'node:os'
import { createRequire } from 'node:module'
import { _electron as electron } from 'playwright'

const require = createRequire(import.meta.url)

function parseArgs(argv) {
  const options = { durationSeconds: 3600, output: null }
  for (let index = 0; index < argv.length; index += 2) {
    const key = argv[index]
    const value = argv[index + 1]
    if (!key?.startsWith('--') || !value || value.startsWith('--')) {
      throw new Error(`Argument invalide près de ${key ?? ''}`)
    }
    if (key === '--duration-seconds') options.durationSeconds = Number(value)
    else if (key === '--output') options.output = resolve(value)
    else throw new Error(`Option inconnue : ${key}`)
  }
  if (
    !Number.isInteger(options.durationSeconds) ||
    options.durationSeconds < 5 ||
    options.durationSeconds > 86_400
  ) {
    throw new Error('--duration-seconds doit être compris entre 5 et 86400.')
  }
  return options
}

function findMosquitto() {
  const candidates = [
    ...(process.env.PATH ?? '')
      .split(delimiter)
      .filter(Boolean)
      .map((folder) => join(folder, 'mosquitto.exe')),
    join(process.env.ProgramFiles ?? 'C:\\Program Files', 'Mosquitto', 'mosquitto.exe'),
    join(
      process.env['ProgramFiles(x86)'] ?? 'C:\\Program Files (x86)',
      'Mosquitto',
      'mosquitto.exe'
    )
  ]
  return candidates.find((candidate) => existsSync(candidate)) ?? null
}

async function reservePort() {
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

async function waitForPort(port, broker) {
  const deadline = Date.now() + 10_000
  while (Date.now() < deadline) {
    if (broker.exitCode !== null)
      throw new Error(`Mosquitto s’est arrêté (code ${broker.exitCode}).`)
    const reachable = await new Promise((resolvePromise) => {
      const socket = createConnection({ host: '127.0.0.1', port })
      const finish = (result) => {
        socket.destroy()
        resolvePromise(result)
      }
      socket.setTimeout(300)
      socket.once('connect', () => finish(true))
      socket.once('timeout', () => finish(false))
      socket.once('error', () => finish(false))
    })
    if (reachable) return
    await new Promise((resolvePromise) => setTimeout(resolvePromise, 100))
  }
  throw new Error('Mosquitto ne répond pas sur son port de test.')
}

let options
try {
  options = parseArgs(process.argv.slice(2))
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Arguments invalides.')
  process.exit(2)
}

if (process.platform !== 'win32') {
  console.error('Ce test de charge est prévu pour Windows, avec les mesures NEXUS actives.')
  process.exit(2)
}

const mosquitto = findMosquitto()
if (!mosquitto) {
  console.error('Mosquitto est nécessaire (installe-le ou ajoute-le au PATH).')
  process.exit(2)
}

const tempRoot = await mkdtemp(join(tmpdir(), 'nexus-mqtt-soak-'))
const userData = join(tempRoot, 'user-data')
await mkdir(userData)
const brokerConfig = join(tempRoot, 'mosquitto.conf')
const port = await reservePort()
await writeFile(
  brokerConfig,
  `listener ${port} 127.0.0.1\nallow_anonymous true\npersistence false\nlog_dest stdout\nlog_type error\n`,
  'utf8'
)

let broker = null
let application = null
let load = null
let loadClosed = null
const report = {
  startedAt: new Date().toISOString(),
  durationSeconds: options.durationSeconds,
  deviceCount: 10,
  intervalMs: 1000,
  samples: []
}

try {
  broker = spawn(mosquitto, ['-c', brokerConfig], {
    windowsHide: true,
    stdio: ['ignore', 'ignore', 'ignore']
  })
  await waitForPort(port, broker)

  application = await electron.launch({
    executablePath: require('electron'),
    args: [resolve('out/main/index.js')],
    cwd: process.cwd(),
    env: { ...process.env, NEXUS_E2E_USER_DATA: userData, NEXUS_E2E_HIDDEN: '1' }
  })
  const page = await application.firstWindow({ timeout: 45_000 })
  await page.getByRole('heading', { name: 'Tableau de bord' }).waitFor({ timeout: 30_000 })
  const connection = await page.evaluate(async (brokerUrl) => {
    return globalThis.window.nexus.mqtt.configure({
      brokerUrl,
      username: 'nexus-load',
      password: 'local-load-only'
    })
  }, `mqtt://127.0.0.1:${port}`)
  assert.equal(connection.ok, true, connection.ok ? '' : connection.error.message)

  const connectionDeadline = Date.now() + 30_000
  while (Date.now() < connectionDeadline) {
    const diagnostics = await page.evaluate(() => globalThis.window.nexus.diagnostics.get())
    if (diagnostics.ok && diagnostics.data.mqttStatus === 'connected') break
    await new Promise((resolvePromise) => setTimeout(resolvePromise, 250))
  }
  const ready = await page.evaluate(() => globalThis.window.nexus.diagnostics.get())
  assert.equal(
    ready.ok && ready.data.mqttStatus === 'connected',
    true,
    'NEXUS doit se connecter au broker de test'
  )
  report.baseline = ready.data

  load = spawn(
    process.execPath,
    [
      resolve('scripts/mqtt-load-test.mjs'),
      '--url',
      `mqtt://127.0.0.1:${port}`,
      '--devices',
      '10',
      '--duration-seconds',
      String(options.durationSeconds),
      '--interval-ms',
      '1000'
    ],
    {
      cwd: process.cwd(),
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: {
        ...process.env,
        NEXUS_MQTT_USERNAME: 'nexus-load',
        NEXUS_MQTT_PASSWORD: 'local-load-only'
      }
    }
  )
  let loadOutput = ''
  loadClosed = new Promise((resolvePromise) => load.once('close', resolvePromise))
  load.stdout.on('data', (chunk) => {
    loadOutput = (loadOutput + chunk.toString()).slice(-8000)
  })
  load.stderr.on('data', (chunk) => {
    loadOutput = (loadOutput + chunk.toString()).slice(-4000)
  })
  const soakStartedAt = Date.now()
  const sampleIntervalMs = Math.min(60_000, Math.max(1000, options.durationSeconds * 100))
  console.log(`Soak démarré : 10 appareils à 1 message/s pendant ${options.durationSeconds} s.`)

  while (load.exitCode === null) {
    await new Promise((resolvePromise) => setTimeout(resolvePromise, sampleIntervalMs))
    const now = Date.now()
    const diagnostics = await page.evaluate(() => globalThis.window.nexus.diagnostics.get())
    assert.equal(diagnostics.ok, true, 'les diagnostics NEXUS doivent rester disponibles')
    const devices = await page.evaluate(() => globalThis.window.nexus.devices.list())
    assert.equal(devices.ok, true, 'la liste des appareils doit rester disponible')
    const sample = {
      elapsedSeconds: Math.floor((now - soakStartedAt) / 1000),
      receivedMessages:
        diagnostics.data.mqtt.receivedMessages - report.baseline.mqtt.receivedMessages,
      rejectedMessages:
        diagnostics.data.mqtt.rejectedMessages - report.baseline.mqtt.rejectedMessages,
      deviceCount: devices.data.filter((device) => device.mqttClientId.startsWith('nexus-load-'))
        .length,
      mainCpuPercent: diagnostics.data.cpuPercent,
      privateMemoryBytes: diagnostics.data.memory.privateBytes,
      databaseSizeBytes: diagnostics.data.databaseSizeBytes,
      connected: diagnostics.data.mqttStatus === 'connected'
    }
    report.samples.push(sample)
    console.log(JSON.stringify(sample))
  }
  await loadClosed
  const finalDiagnostics = await page.evaluate(() => globalThis.window.nexus.diagnostics.get())
  const finalDevices = await page.evaluate(() => globalThis.window.nexus.devices.list())
  assert.equal(finalDiagnostics.ok, true)
  assert.equal(finalDevices.ok, true)
  report.finishedAt = new Date().toISOString()
  report.actualDurationSeconds = Math.floor((Date.now() - soakStartedAt) / 1000)
  report.finalReceivedMessages =
    finalDiagnostics.data.mqtt.receivedMessages - report.baseline.mqtt.receivedMessages
  report.finalRejectedMessages =
    finalDiagnostics.data.mqtt.rejectedMessages - report.baseline.mqtt.rejectedMessages
  report.finalDeviceCount = finalDevices.data.filter((device) =>
    device.mqttClientId.startsWith('nexus-load-')
  ).length
  report.finalConnected = finalDiagnostics.data.mqttStatus === 'connected'
  report.samples.push({
    elapsedSeconds: report.actualDurationSeconds,
    receivedMessages: report.finalReceivedMessages,
    rejectedMessages: report.finalRejectedMessages,
    deviceCount: report.finalDeviceCount,
    mainCpuPercent: finalDiagnostics.data.cpuPercent,
    privateMemoryBytes: finalDiagnostics.data.memory.privateBytes,
    databaseSizeBytes: finalDiagnostics.data.databaseSizeBytes,
    connected: report.finalConnected
  })
  assert.equal(load.exitCode, 0, `le générateur doit finir sans erreur : ${loadOutput}`)
  assert.equal(report.finalDeviceCount, 10, 'NEXUS doit avoir reçu les messages des dix appareils')
  assert.ok(
    report.finalReceivedMessages >= options.durationSeconds * 9.5,
    'NEXUS doit recevoir presque tous les messages attendus'
  )
  assert.equal(
    report.finalRejectedMessages,
    0,
    'les appareils restent sous la limite MQTT configurée'
  )
  assert.equal(report.finalConnected, true, 'NEXUS doit rester connecté au broker')

  if (options.output) {
    await mkdir(dirname(options.output), { recursive: true })
    await writeFile(options.output, `${JSON.stringify(report, null, 2)}\n`, 'utf8')
  }
  console.log(`Soak réussi : ${JSON.stringify({ ...report, baseline: undefined })}`)
} finally {
  if (load && load.exitCode === null) {
    load.kill()
    if (loadClosed) await loadClosed
  }
  if (application) await application.close().catch(() => undefined)
  if (broker && broker.exitCode === null) {
    broker.kill()
    await new Promise((resolvePromise) => broker.once('exit', resolvePromise))
  }
  const resolvedRoot = resolve(tempRoot)
  const resolvedTemp = resolve(tmpdir())
  assert.ok(
    resolvedRoot.startsWith(`${resolvedTemp}${sep}`) && resolvedRoot.includes('nexus-mqtt-soak-'),
    'nettoyage limité au répertoire temporaire généré'
  )
  await rm(resolvedRoot, { recursive: true, force: true })
}
