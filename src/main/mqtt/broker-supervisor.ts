import { spawn, type ChildProcess } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import { createConnection } from 'node:net'
import { networkInterfaces } from 'node:os'
import { dirname, join } from 'node:path'
import { app } from 'electron'
import type { MqttConnectionInput } from '@shared/types/ipc'
import { log } from '../core/logger'
import { AppError } from '../core/errors'
import { findMosquitto } from './mosquitto'

const APP_USER = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/

export interface BrokerDeviceAccount {
  username: string
  password: string
}

function delay(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds))
}

function canConnect(host: string, port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = createConnection({ host, port })
    const finish = (connected: boolean): void => {
      socket.destroy()
      resolve(connected)
    }
    socket.setTimeout(500)
    socket.once('connect', () => finish(true))
    socket.once('timeout', () => finish(false))
    socket.once('error', () => finish(false))
  })
}

function getPrivateIpv4Addresses(): string[] {
  const addresses: string[] = []
  for (const entries of Object.values(networkInterfaces())) {
    for (const entry of entries ?? []) {
      if (entry.family !== 'IPv4' || entry.internal) continue
      const octets = entry.address.split('.').map(Number)
      const isPrivate =
        octets[0] === 10 ||
        (octets[0] === 192 && octets[1] === 168) ||
        (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31) ||
        (octets[0] === 169 && octets[1] === 254)
      if (isPrivate) addresses.push(entry.address)
    }
  }
  return addresses
}

function setPasswordFileEntry(
  executable: string,
  filePath: string,
  username: string,
  password: string,
  create: boolean
): Promise<void> {
  return new Promise((resolve, reject) => {
    const args = ['-H', 'sha512-pbkdf2', ...(create ? ['-c'] : []), filePath, username]
    const child = spawn(executable, args, {
      windowsHide: true,
      stdio: ['pipe', 'ignore', 'pipe']
    })
    let stderr = ''
    child.stderr?.on('data', (chunk: Buffer) => {
      stderr = (stderr + chunk.toString('utf8')).slice(-1000)
    })
    child.once('error', reject)
    child.once('close', (code) => {
      if (code === 0) resolve()
      else
        reject(new AppError('INTERNAL_ERROR', `mosquitto_passwd a echoue${stderr.trim() ? ` : ${stderr.trim()}` : '.'}`))
    })
    child.stdin?.end(`${password}\n${password}\n`)
  })
}

export class BrokerSupervisor {
  private process: ChildProcess | null = null
  private startedWithKey: string | null = null
  private configDirectory: string | null = null
  private credentials: MqttConnectionInput | null = null
  private deviceAccount: BrokerDeviceAccount | null = null
  private restartTimer: ReturnType<typeof setTimeout> | null = null
  private stableTimer: ReturnType<typeof setTimeout> | null = null
  private restartAttempts = 0

  isManaged(): boolean {
    return this.process !== null && this.process.exitCode === null
  }

  async start(
    credentials: MqttConnectionInput,
    deviceAccount: BrokerDeviceAccount | null = null
  ): Promise<boolean> {
    const url = new URL(credentials.brokerUrl)
    const loopback = ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname.toLowerCase())
    if (!loopback || url.protocol !== 'mqtt:') {
      await this.stop()
      return false
    }

    const port = Number(url.port || 1883)
    const credentialKey = [
      credentials.brokerUrl,
      credentials.username,
      credentials.password,
      deviceAccount?.username ?? '',
      deviceAccount?.password ?? ''
    ].join('\u0000')
    if (this.isManaged() && this.startedWithKey === credentialKey) {
      this.deviceAccount = deviceAccount
      return true
    }
    await this.stop()

    if (await canConnect('127.0.0.1', port)) {
      log.info('MQTT broker already listens on the configured port; using the existing broker', {
        port
      })
      return false
    }

    const directory = join(app.getPath('userData'), 'mqtt')
    await mkdir(directory, { recursive: true })

    const mosquittoPath = findMosquitto()
    if (!mosquittoPath) {
      log.warn('Mosquitto executable not found; broker startup skipped')
      return false
    }
    if (!APP_USER.test(credentials.username)) {
      throw new AppError(
        'VALIDATION_ERROR',
        "Le nom d'utilisateur MQTT ne peut contenir que des lettres, chiffres, points, tirets et underscores."
      )
    }
    if (deviceAccount && !APP_USER.test(deviceAccount.username)) {
      throw new AppError('VALIDATION_ERROR', "Le nom d'utilisateur MQTT partage des appareils est invalide.")
    }
    if (deviceAccount && deviceAccount.username === credentials.username) {
      throw new AppError('VALIDATION_ERROR', "Le compte MQTT partage des appareils doit etre different du compte NEXUS.")
    }

    await mkdir(directory, { recursive: true })
    const passwordFile = join(directory, 'passwd')
    const aclFile = join(directory, 'acl')
    const configFile = join(directory, 'mosquitto.conf')
    const dataDirectory = join(directory, 'data')
    await mkdir(dataDirectory, { recursive: true })

    const passwordTool = join(dirname(mosquittoPath), 'mosquitto_passwd.exe')
    await setPasswordFileEntry(
      passwordTool,
      passwordFile,
      credentials.username,
      credentials.password,
      !existsSync(passwordFile)
    )
    if (deviceAccount) {
      await setPasswordFileEntry(
        passwordTool,
        passwordFile,
        deviceAccount.username,
        deviceAccount.password,
        false
      )
    }

    const aclLines = [`user ${credentials.username}`, 'topic readwrite nexus/v1/#', '']
    if (deviceAccount) {
      aclLines.push(`user ${deviceAccount.username}`, '')
    }
    aclLines.push('pattern readwrite nexus/v1/%u/#', 'pattern readwrite nexus/v1/%c/#')
    await writeFile(aclFile, `${aclLines.join('\n')}\n`, { encoding: 'utf8', mode: 0o600 })

    const asConfigPath = (path: string): string => path.replaceAll('\\', '/')
    const config = [
      'allow_anonymous false',
      `password_file ${asConfigPath(passwordFile)}`,
      `acl_file ${asConfigPath(aclFile)}`,
      `listener ${port} 127.0.0.1`,
      ...getPrivateIpv4Addresses().map((address) => `listener ${port} ${address}`),
      'persistence true',
      `persistence_location ${asConfigPath(`${dataDirectory}/`)}`,
      'autosave_interval 300',
      'log_dest stdout',
      'log_type error',
      'log_type warning',
      'connection_messages true'
    ].join('\n')
    await writeFile(configFile, `${config}\n`, { encoding: 'utf8', mode: 0o600 })

    const child = spawn(mosquittoPath, ['-c', configFile], {
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe']
    })
    this.process = child
    this.startedWithKey = credentialKey
    this.configDirectory = directory
    this.credentials = { ...credentials }
    this.deviceAccount = deviceAccount ? { ...deviceAccount } : null
    child.stdout?.on('data', (chunk: Buffer) => this.logBrokerOutput(chunk))
    child.stderr?.on('data', (chunk: Buffer) => this.logBrokerOutput(chunk))
    child.once('error', (error) => {
      log.error('Mosquitto process failed to start', error)
      if (this.process === child) this.process = null
    })
    child.once('exit', (code, signal) => {
      if (this.process === child) {
        if (this.stableTimer) clearTimeout(this.stableTimer)
        this.stableTimer = null
        log.warn('Managed Mosquitto process exited', { code, signal })
        this.process = null
        this.startedWithKey = null
        this.scheduleRestart()
      }
    })

    for (let attempt = 0; attempt < 30; attempt += 1) {
      if (child.exitCode !== null) break
      if (await canConnect('127.0.0.1', port)) {
        this.stableTimer = setTimeout(() => {
          this.restartAttempts = 0
          this.stableTimer = null
        }, 60_000)
        log.info('Managed Mosquitto broker started', { port })
        return true
      }
      await delay(100)
    }

    await this.stop()
    this.credentials = null
    throw new AppError('INTERNAL_ERROR', `Mosquitto ne repond pas sur le port local ${port}. Verifie qu'aucun autre service n'utilise ce port, puis consulte le journal NEXUS.`)
  }

  async stop(): Promise<void> {
    const child = this.process
    this.process = null
    this.startedWithKey = null
    this.configDirectory = null
    this.credentials = null
    this.deviceAccount = null
    if (this.restartTimer) clearTimeout(this.restartTimer)
    this.restartTimer = null
    if (this.stableTimer) clearTimeout(this.stableTimer)
    this.stableTimer = null
    if (!child || child.exitCode !== null) return

    await new Promise<void>((resolve) => {
      const timer = setTimeout(() => {
        child.kill()
        resolve()
      }, 3000)
      child.once('exit', () => {
        clearTimeout(timer)
        resolve()
      })
      child.kill()
    })
    log.info('Managed Mosquitto broker stopped')
  }

  getConfigDirectory(): string | null {
    return this.configDirectory
  }

  getDeviceEndpoint(): { host: string; port: number } {
    if (!this.isManaged() || !this.configDirectory || !this.credentials || !this.deviceAccount) {
      throw new AppError(
        'VALIDATION_ERROR',
        "Identifiants partages indisponibles. NEXUS ne peut les generer que quand il demarre et gere lui-meme Mosquitto (compte/ACL provisionnes). Si le port est deja utilise par un autre Mosquitto, arrete ce service ou choisis un port local libre (ex. mqtt://127.0.0.1:1884), puis clique sur 'Enregistrer et connecter'."
      )
    }
    const url = new URL(this.credentials.brokerUrl)
    const port = Number(url.port || 1883)
    const host = getPrivateIpv4Addresses()[0]
    if (!host) {
      throw new AppError(
        'VALIDATION_ERROR',
        "Aucune adresse IPv4 privee detectee (Wi-Fi/Ethernet requis pour exposer le broker aux ESP32)."
      )
    }
    return { host, port }
  }

  private logBrokerOutput(chunk: Buffer): void {
    for (const line of chunk.toString('utf8').split(/\r?\n/).filter(Boolean)) {
      log.debug('Mosquitto', line.slice(0, 500))
    }
  }

  private scheduleRestart(): void {
    const credentials = this.credentials
    const deviceAccount = this.deviceAccount
    if (!credentials || this.restartAttempts >= 5) {
      if (credentials) log.error('Managed Mosquitto stopped after five restart attempts')
      return
    }
    const wait = Math.min(1000 * 2 ** this.restartAttempts, 60_000)
    this.restartAttempts += 1
    log.warn('Restarting managed Mosquitto', { attempt: this.restartAttempts, waitMs: wait })
    this.restartTimer = setTimeout(() => {
      this.restartTimer = null
      if (this.credentials) {
        void this.start(credentials, deviceAccount).catch((error: unknown) => {
          log.error('Managed Mosquitto restart failed', error)
        })
      }
    }, wait)
  }
}
