import { isIPv4 } from 'node:net'
import Bonjour, { type Browser, type Service } from 'bonjour-service'

export interface DiscoveryCandidate {
  mqttClientId: string
  name: string
  type: string
  model: string | null
  firmware: string | null
  ip: string | null
  port: number
}

export interface DiscoveryState {
  candidates: DiscoveryCandidate[]
  error: string | null
}

const DEVICE_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/

function value(input: unknown, maxLength: number): string | null {
  if (typeof input !== 'string') return null
  const trimmed = input.trim()
  return trimmed && trimmed.length <= maxLength ? trimmed : null
}

function candidateFrom(service: Service): DiscoveryCandidate | null {
  const txt = service.txt as Record<string, unknown> | undefined
  const mqttClientId = value(txt?.id, 64)
  if (
    !mqttClientId ||
    !DEVICE_ID.test(mqttClientId) ||
    !Number.isInteger(service.port) ||
    service.port < 1 ||
    service.port > 65535
  ) return null
  const addresses = service.addresses ?? []
  const ip = addresses.find(isIPv4) ?? null
  return {
    mqttClientId,
    name: value(service.name, 80) ?? mqttClientId,
    type: value(txt?.type, 60) ?? 'unknown',
    model: value(txt?.model, 80),
    firmware: value(txt?.fw, 80),
    ip,
    port: service.port
  }
}

export class DeviceDiscoveryService {
  private readonly bonjour = new Bonjour({}, (error: unknown) => {
    this.error = error instanceof Error ? error.message.slice(0, 200) : 'Erreur mDNS.'
    this.notify()
  })
  private browser: Browser | null = null
  private readonly candidates = new Map<string, DiscoveryCandidate>()
  private readonly listeners = new Set<(state: DiscoveryState) => void>()
  private error: string | null = null

  start(): void {
    if (this.browser) return
    this.error = null
    const browser = this.bonjour.find({ type: 'nexus', protocol: 'tcp' })
    browser.on('up', (service) => {
      const candidate = candidateFrom(service)
      if (!candidate) return
      this.candidates.set(candidate.mqttClientId, candidate)
      this.notify()
    })
    browser.on('down', (service) => {
      const candidate = candidateFrom(service)
      if (candidate) {
        this.candidates.delete(candidate.mqttClientId)
        this.notify()
      }
    })
    this.browser = browser
  }

  list(): DiscoveryState {
    return { candidates: [...this.candidates.values()], error: this.error }
  }

  onChange(listener: (state: DiscoveryState) => void): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  stop(): void {
    this.browser?.stop()
    this.browser = null
    this.candidates.clear()
    this.bonjour.destroy()
    this.notify()
  }

  private notify(): void {
    const state = this.list()
    for (const listener of this.listeners) listener(state)
  }
}
