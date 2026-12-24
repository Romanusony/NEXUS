import { createServer, type Server } from 'node:https'
import { networkInterfaces } from 'node:os'
import { randomBytes, randomUUID, X509Certificate } from 'node:crypto'
import type { RequestOf, RemoteStatus } from '@shared/actions'
import { linkRequest } from '@shared/schemas/links'
import type { LocalLinks } from './local-links'
import type { DeviceRepository } from '../repositories/device-repository'
import { mobile } from './mobile'
export function privateIP(s: string) {
  return /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(s)
}
export class Pairing {
  private code = ''
  private until = 0
  private sessions = new Map<string, { name: string; id: string }>()
  issue() {
    this.code = randomBytes(32).toString('hex')
    this.until = Date.now() + 120000
    return this.code
  }
  redeem(code: string, name: string) {
    if (!code || code !== this.code || Date.now() >= this.until) return
    this.code = ''
    const token = randomBytes(32).toString('hex')
    this.sessions.set(token, { name, id: randomUUID() })
    return token
  }
  valid(t: string) {
    return this.sessions.has(t)
  }
  list() {
    return [...this.sessions.values()]
  }
  revoke(id: string) {
    for (const [k, v] of this.sessions) if (v.id === id) this.sessions.delete(k)
  }
}
export class Remote {
  private server?: Server
  private pairing = new Pairing()
  private url?: string
  private fingerprint?: string
  private starting = false
  constructor(
    private links: LocalLinks,
    private devices: DeviceRepository,
    private weather: () => string
  ) {}
  stop() {
    this.server?.close()
    this.server?.closeAllConnections()
    this.server = undefined
    this.url = undefined
    this.fingerprint = undefined
    this.pairing = new Pairing()
  }
  async run(q: RequestOf<'remote'>): Promise<RemoteStatus> {
    const addresses = Object.values(networkInterfaces())
      .flat()
      .flatMap((i) =>
        i && i.family === 'IPv4' && !i.internal && privateIP(i.address) ? [i.address] : []
      )
    if (q.cmd === 'stop') this.stop()
    if (q.cmd === 'revoke' && q.id) this.pairing.revoke(q.id)
    if (q.cmd === 'start') {
      if (!q.id || !addresses.includes(q.id) || this.server || this.starting)
        throw Error('Choisissez une interface privée disponible.')
      this.starting = true
      try {
        await this.start(q.id)
      } finally {
        this.starting = false
      }
    }
    let qr: string | undefined
    if (q.cmd === 'pair' && this.url) {
      const QR = await import('qrcode')
      qr = await QR.toDataURL(this.url + '/#' + this.pairing.issue(), { width: 280 })
    }
    return {
      addresses,
      url: this.url,
      qr,
      fingerprint: this.fingerprint,
      phones: this.pairing.list()
    }
  }
  private async start(ip: string) {
    const { generate } = await import('selfsigned')
    const keys = await generate([{ name: 'commonName', value: 'NEXUS Remote' }], {
      keySize: 2048,
      algorithm: 'sha256',
      extensions: [
        { name: 'basicConstraints', cA: false },
        { name: 'subjectAltName', altNames: [{ type: 7, ip }] }
      ]
    })
    const origin = 'https://' + ip + ':47831'
    const server = createServer(
      { key: keys.private, cert: keys.cert, minVersion: 'TLSv1.2', requestTimeout: 10000 },
      async (req, res) => {
        const end = (status: number, data: unknown = {}) => {
          res.writeHead(status, { 'Content-Type': 'application/json' })
          res.end(JSON.stringify(data))
        }
        res.setHeader('Cache-Control', 'no-store')
        res.setHeader(
          'Content-Security-Policy',
          "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'"
        )
        res.setHeader('Referrer-Policy', 'no-referrer')
        const client = req.socket.remoteAddress ?? ''
        if (
          (!privateIP(client) && !(ip === '127.0.0.1' && client === ip)) ||
          'https://' + req.headers.host !== origin ||
          this.server !== server
        )
          return end(403)
        if (req.method === 'GET' && req.url === '/') {
          res.writeHead(200, { 'Content-Type': 'text/html;charset=utf-8' })
          res.end(mobile)
          return
        }
        if (
          req.method !== 'POST' ||
          req.headers.origin !== origin ||
          req.headers['content-type'] !== 'application/json'
        )
          return end(403)
        try {
          let raw = ''
          for await (const chunk of req) {
            raw += chunk
            if (raw.length > 1024) return end(413)
          }
          const body = JSON.parse(raw)
          if (req.url === '/pair') {
            const token = this.pairing.redeem(body.code, client)
            return token ? end(200, { token }) : end(401)
          }
          const auth = req.headers.authorization ?? ''
          if (!auth.startsWith('Bearer ') || !this.pairing.valid(auth.slice(7))) return end(401)
          const links = this.links.snapshot().filter((l) => l.saved)
          if (req.url === '/data')
            return end(200, {
              weather: this.weather(),
              devices: [
                ...this.devices
                  .list()
                  .map((d) => ({ name: d.name, status: d.status, values: d.lastState?.telemetry })),
                ...links.map((l) => ({
                  id: l.id,
                  name: l.model + ' · ' + l.id.slice(-4),
                  status: l.status,
                  values: l.values,
                  brightness: l.brightness,
                  control:
                    l.transport === 'ble'
                      ? 'ble'
                      : !l.manifest && l.capabilities.includes('led')
                        ? 'usb'
                        : null
                }))
              ]
            })
          if (req.url === '/control') {
            const target = links.find((l) => l.id === body.id && l.status === 'ready')
            if (!target) return end(404)
            if (target.transport === 'ble')
              await this.links.run(
                linkRequest.parse({ op: 'light', id: target.id, value: body.value })
              )
            else if (
              !target.manifest &&
              target.capabilities.includes('led') &&
              typeof body.value === 'boolean'
            )
              await this.links.run({ op: 'send', id: target.id, value: body.value ? 'ON' : 'OFF' })
            else return end(403)
            return end(200)
          }
          return end(404)
        } catch {
          return end(400)
        }
      }
    )
    server.maxConnections = 12
    await new Promise<void>((resolve, reject) => {
      server.once('error', reject)
      server.listen(47831, ip, resolve)
    })
    this.server = server
    this.url = origin
    this.fingerprint = new X509Certificate(keys.cert).fingerprint256
    return keys.cert
  }
}
