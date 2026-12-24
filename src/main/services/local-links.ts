import { app, BrowserWindow } from 'electron'
import { spawn, execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { StringDecoder } from 'node:string_decoder'
import { SerialPort } from 'serialport'
import { address, linkRequest, type Link, type LinkRequest } from '@shared/schemas/links'
import { IPC_CHANNELS } from '@shared/constants/channels'
import type { NexusDatabase } from '../db/database'
import { handle } from '../ipc/handle'
import { Scope } from './scope'
import { z } from 'zod'
import { com } from '@shared/schemas/links'
import { frame, receive } from './link-protocol'

const helper = () =>
  app.isPackaged
    ? join(process.resourcesPath, 'NexusBle.exe')
    : join(app.getAppPath(), 'build', 'NexusBle.exe')
type Session = {
  link: Link
  stop: () => void
  send?: (data: string) => void
  brightness?: (value: number) => void
  rgb?: (value: string, smooth: boolean) => void
  attempt: number
  timer?: ReturnType<typeof setTimeout>
}
const storage = 'links.govee'
export class LocalLinks {
  private sessions = new Map<string, Session>()
  private scanning?: Promise<void>
  private notifyTimer?: ReturnType<typeof setTimeout>
  constructor(
    private db: NexusDatabase,
    private reserved: (port: string) => boolean = () => false
  ) {}
  readonly scope = new Scope()
  snapshot() {
    return Array.from(this.sessions.values(), (s) => s.link)
  }
  onState?: (link: Link) => void
  private changed() {
    if (this.notifyTimer) return
    this.notifyTimer = setTimeout(() => {
      this.notifyTimer = undefined
      for (const s of this.sessions.values()) this.onState?.(s.link)
      for (const w of BrowserWindow.getAllWindows())
        if (!w.isDestroyed()) w.webContents.send(IPC_CHANNELS.LINK_EVENT, this.snapshot())
    }, 100)
  }
  private session(id: string) {
    const old = this.sessions.get(id)
    if (old) return old
    const ble = address.safeParse(id).success
    const s: Session = {
      stop: () => {},
      attempt: 0,
      link: {
        id,
        transport: ble ? 'ble' : 'usb',
        model: ble ? 'Govee H613D' : 'Port série',
        status: 'offline',
        log: [],
        capabilities: ble ? ['rgb', 'brightness', 'power'] : []
      }
    }
    this.sessions.set(id, s)
    return s
  }
  private save() {
    this.db.setSetting(
      storage,
      JSON.stringify(
        this.snapshot()
          .filter((l) => l.saved)
          .map((l) => ({ id: l.id, retry: !!l.retry, baud: l.baud }))
      )
    )
  }
  start() {
    handle<LinkRequest, Link[]>(IPC_CHANNELS.LINK, linkRequest, async (req) => {
      await this.run(req)
      if (req.op !== 'list' && !(req.op === 'light' && typeof req.value === 'number'))
        this.changed()
      return this.snapshot()
    })
    handle(IPC_CHANNELS.SCOPE, z.object({ id: com, after: z.number().nonnegative() }), (q) =>
      this.scope.read(q.id, q.after)
    )
    try {
      const saved: unknown = JSON.parse(this.db.getSetting(storage) ?? '[]')
      if (Array.isArray(saved))
        for (const item of saved) {
          const usb = linkRequest.safeParse({
            op: 'usb',
            id: item?.id,
            baud: item?.baud,
            retry: item?.retry
          })
          if (!address.safeParse(item?.id).success && !usb.success) continue
          const s = this.session(item.id)
          s.link.saved = true
          s.link.retry = item.retry === true
          if (usb.success && usb.data.op === 'usb') s.link.baud = usb.data.baud
          if (s.link.retry) this.open(s)
        }
    } catch {
      /* Un réglage illisible ne doit pas bloquer le démarrage. */
    }
  }
  stop() {
    for (const s of this.sessions.values()) this.close(s)
    if (this.notifyTimer) clearTimeout(this.notifyTimer)
    this.sessions.clear()
  }
  private close(s: Session) {
    clearTimeout(s.timer)
    this.scope.disconnect(s.link.id)
    s.stop()
    s.stop = () => {}
    s.send = undefined
    s.brightness = undefined
    s.rgb = undefined
    Object.assign(s.link, {
      status: 'offline',
      led: undefined,
      blink: undefined,
      error: undefined,
      key: undefined,
      keys: undefined,
      manifest: undefined,
      values: undefined,
      brightness: undefined
    })
    if (s.link.transport === 'usb') Object.assign(s.link, { model: 'Port série', capabilities: [] })
  }
  private async scan() {
    const { stdout } = await promisify(execFile)(helper(), ['scan'], {
      windowsHide: true,
      timeout: 12000
    })
    const found = new Set(
      stdout
        .trim()
        .split(/\s+/)
        .filter((id) => address.safeParse(id).success)
    )
    for (const [id, s] of this.sessions)
      if (s.link.transport === 'ble' && !s.link.saved && !found.has(id)) this.sessions.delete(id)
    for (const id of found) this.session(id)
  }
  projectSend?: (id: string, value: string) => Promise<void>
  async run(r: LinkRequest) {
    if (r.op === 'send' && r.value.includes('gpio_write')) throw Error('Utilisez le panneau GPIO.')
    if ((r.op === 'send' || r.op === 'gpio') && this.reserved(r.id) && this.projectSend) {
      return this.projectSend(
        r.id,
        r.op === 'gpio' ? this.scope.write(r.id, r.n, r.value) : r.value
      )
    }
    if (r.op === 'list') return
    if (r.op === 'scan') {
      this.scanning ??= this.scan().finally(() => {
        this.scanning = undefined
      })
      return this.scanning
    }
    const s = r.op === 'usb' ? this.session(r.id) : this.sessions.get(r.id)
    if (!s) throw Error('Appareil introuvable. Relancez la détection.')
    const l = s.link
    if (r.op === 'disconnect' || r.op === 'forget') {
      l.retry = false
      this.close(s)
      if (r.op === 'forget') this.sessions.delete(l.id)
      this.save()
      return
    }
    if (r.op === 'gpio') {
      if (!s.send || l.status !== 'ready') throw Error('Port déconnecté')
      s.send(this.scope.write(l.id, r.n, r.value))
      return
    }
    if (r.op === 'invoke') {
      const operation = r.value
      if (!s.send || l.status !== 'ready' || !l.manifest) throw Error('Appareil non identifié.')
      const allowed =
        operation.type === 'command'
          ? l.manifest.commands.some((item) => item.id === operation.id)
          : l.manifest.settings.some(
              (item) =>
                item.id === operation.id &&
                typeof operation.value === (item.kind === 'text' ? 'string' : item.kind)
            )
      if (!allowed) throw Error('Commande ou paramètre absent du manifeste.')
      s.send(JSON.stringify({ schema: 1, ...operation }))
      return
    }
    if (r.op === 'send' || r.op === 'light') {
      if (!s.send || l.status !== 'ready' || (r.op === 'light' && l.transport !== 'ble'))
        throw Error('Appareil non connecté ou non identifié.')
      if (r.op === 'light' && typeof r.value === 'number' && s.brightness) {
        s.brightness(r.value)
        return
      }
      if (r.op === 'light' && typeof r.value === 'string' && s.rgb) {
        s.rgb(r.value, !!r.smooth)
        return
      }
      s.send(r.op === 'light' ? frame(r.value) : r.value)
      return
    }
    if (l.status === 'ready' || l.status === 'connecting') return
    if (r.op === 'usb') {
      l.baud = r.baud
      l.retry = r.retry
      l.saved = true
      this.save()
    } else {
      l.saved = true
      l.retry = true
      this.save()
    }
    s.attempt = 0
    this.open(s)
  }
  private open(s: Session) {
    this.close(s)
    const l = s.link
    l.status = 'connecting'
    this.changed()
    let active = true
    const log = (msg: string) => {
      if (l.transport === 'usb') this.scope.receive(l.id, msg)
      l.log.push(new Date().toLocaleTimeString('fr-FR') + ' ' + msg.slice(0, 256))
      if (l.log.length > 80) l.log.shift()
      this.changed()
    }
    const fail = (reason: string, retry = true) => {
      if (!active) return
      this.close(s)
      l.status = 'error'
      log('! ' + reason)
      l.error = reason
      if (l.retry && retry) {
        const delay = Math.min(60, 2 ** Math.min(6, ++s.attempt))
        l.error += ' · nouvel essai dans ' + delay + ' s'
        s.timer = setTimeout(() => this.open(s), delay * 1000)
      }
      this.changed()
    }
    if (l.transport === 'ble') {
      l.log = []
      const child = spawn(helper(), [l.id], { windowsHide: true })
      let detail = ''
      let busy = false
      let pending: number | undefined
      let sentBrightness: number | undefined
      let currentColor: number[] | undefined
      let sentColor: number[] | undefined
      let ramp: number[][] = []
      let colorTimer: ReturnType<typeof setTimeout> | undefined
      const nextColor = () => {
        if (!active || busy || colorTimer || !ramp.length) return
        colorTimer = setTimeout(() => {
          colorTimer = undefined
          if (!active || busy || !ramp.length) return
          sentColor = ramp.shift()!
          s.send?.(frame('#' + Buffer.from(sentColor).toString('hex')))
        }, 90)
      }
      s.rgb = (hex, smooth) => {
        const target = [...Buffer.from(hex.slice(1), 'hex')]
        const start = sentColor ?? currentColor
        const count = smooth && start ? 7 : 1
        ramp = Array.from({ length: count }, (_, i) =>
          target.map((v, k) =>
            start ? Math.round(start[k] + ((v - start[k]) * (i + 1)) / count) : v
          )
        )
        nextColor()
      }
      let brightnessTimer: ReturnType<typeof setTimeout> | undefined
      const flushBrightness = () => {
        if (busy || pending === undefined || brightnessTimer) return
        brightnessTimer = setTimeout(() => {
          brightnessTimer = undefined
          if (!active || busy || pending === undefined) return
          sentBrightness = pending
          pending = undefined
          s.send?.(frame(sentBrightness))
        }, 65)
      }
      s.brightness = (value) => {
        if (
          value === pending ||
          (pending === undefined && value === (sentBrightness ?? l.brightness))
        )
          return
        pending = value
        flushBrightness()
      }
      s.stop = () => {
        active = false
        clearTimeout(brightnessTimer)
        clearTimeout(colorTimer)
        child.stdin.end()
        const deadline = setTimeout(() => child.kill(), 1000)
        child.once('close', () => clearTimeout(deadline))
      }
      child.stderr.on('data', (data) => {
        detail = String(data).trim().slice(0, 200)
      })
      child.on('error', (e) => fail(e.message))
      child.stdin.on('error', (e) => fail(e.message))
      child.on('close', () => fail(detail || 'Connexion Bluetooth perdue'))
      s.timer = setTimeout(() => fail('Délai de connexion Bluetooth dépassé'), 18000)
      createInterface({ input: child.stdout }).on('line', (line) => {
        if (!active) return
        if (line === 'READY') {
          clearTimeout(s.timer)
          l.status = 'ready'
          s.attempt = 0
          this.changed()
        } else if (line === 'SENT') {
          busy = false
          if (sentColor) {
            currentColor = sentColor
            sentColor = undefined
          }
          nextColor()
          clearTimeout(s.timer)
          if (sentBrightness !== undefined) l.brightness = sentBrightness
          sentBrightness = undefined
          log('Écriture Bluetooth transmise · état non confirmé')
          flushBrightness()
        }
      })
      s.send = (data) => {
        if (data.startsWith('3301')) ramp = []
        if (busy) throw Error('Commande précédente encore en cours.')
        busy = true
        s.timer = setTimeout(() => fail('Écriture Bluetooth sans réponse'), 8000)
        child.stdin.write(data + '\n')
      }
      return
    }
    if (this.reserved(l.id)) return fail('Port réservé à un appareil de projet.', false)
    const port = new SerialPort({ path: l.id, baudRate: l.baud!, autoOpen: false })
    let buffer = ''
    const decoder = new StringDecoder('utf8')
    let discard = false
    let probe: ReturnType<typeof setTimeout> | undefined
    let asked = false
    let awaiting: string | undefined
    s.stop = () => {
      active = false
      clearTimeout(probe)
      if (port.isOpen) port.close(() => {})
    }
    port.on('error', (e) => fail(e.message))
    port.on('close', () => fail('Port fermé ou câble débranché'))
    const send = (data: string) => {
      log('→ ' + data)
      port.write(data + '\n', (err) => {
        if (err) fail(err.message)
      })
    }
    s.send = (data) => {
      if (awaiting) throw Error('En attente de la réponse à ' + awaiting)
      if (
        !l.manifest &&
        ((data === 'PING' && l.capabilities.includes('ping')) ||
          (l.capabilities.includes('led') &&
            ['ON', 'OFF', 'TOGGLE', 'BLINK', 'STATUS'].includes(data)))
      ) {
        awaiting = data
        if (data !== 'PING') {
          l.led = undefined
          l.blink = undefined
        }
        s.timer = setTimeout(() => fail('Aucune réponse à ' + data), 3500)
      }
      send(data)
    }
    port.on('data', (data: Buffer) => {
      if (!active) return
      for (const char of decoder.write(data)) {
        if (char === '\n') {
          if (!discard && buffer) {
            log('← ' + buffer)
            const identifying = l.status === 'connecting'
            if (asked) receive(l, buffer)
            if (
              awaiting &&
              (buffer.startsWith('ERR ') ||
                (awaiting === 'PING'
                  ? buffer === 'PONG'
                  : awaiting === 'STATUS'
                    ? /^STATE [01] [01]$/.test(buffer)
                    : buffer === 'ACK ' + awaiting))
            ) {
              if (buffer === 'ACK ' + awaiting) awaiting = 'STATUS'
              else {
                clearTimeout(s.timer)
                awaiting = undefined
              }
            }
            if (identifying && l.status === 'ready') {
              clearTimeout(s.timer)
              clearTimeout(probe)
              s.attempt = 0
            }
          }
          buffer = ''
          discard = false
        } else if (char !== '\r') {
          if (buffer.length < 4096) buffer += char
          else discard = true
        }
      }
    })
    port.open((err) => {
      if (!active) {
        if (port.isOpen) port.close(() => {})
        return
      }
      if (err) return fail('Port occupé ou indisponible · ' + err.message)
      // Le chargeur de démarrage du Nano peut réinitialiser la carte à l’ouverture.
      probe = setTimeout(() => {
        asked = true
        send('HELLO NEXUS 1')
      }, 2200)
      s.timer = setTimeout(() => {
        if (!active || l.status !== 'connecting') return
        l.status = 'ready'
        l.model = 'Appareil USB générique'
        s.attempt = 0
        this.changed()
      }, 6500)
    })
  }
}
