import { isIP } from 'node:net'
import { networkInterfaces, type NetworkInterfaceInfo } from 'node:os'
import Bonjour, { type Service } from 'bonjour-service'

export interface WledDiscoveryResult {
  host: string
  name: string
  version: string | null
}

function isPrivateIpv4(host: string): boolean {
  if (isIP(host) !== 4) return false
  const [a, b] = host.split('.').map(Number)
  return a === 10 || (a === 192 && b === 168) || (a === 172 && b! >= 16 && b! <= 31)
}

function ipv4Number(address: string): number {
  return address.split('.').reduce((value, part) => ((value << 8) | Number(part)) >>> 0, 0)
}

function ipv4String(value: number): string {
  return [24, 16, 8, 0].map((shift) => (value >>> shift) & 255).join('.')
}

function localSubnetTargets(): string[] {
  const targets = new Set<string>()
  const interfaces = Object.values(networkInterfaces()).flatMap((items) => items ?? [])
  for (const info of interfaces) {
    const address = info as NetworkInterfaceInfo
    if (address.internal || address.family !== 'IPv4' || !isPrivateIpv4(address.address)) continue

    const hostNumber = ipv4Number(address.address)
    const maskNumber = ipv4Number(address.netmask)
    let network = (hostNumber & maskNumber) >>> 0
    let broadcast = (network | (~maskNumber >>> 0)) >>> 0
    if (broadcast - network > 513) {
      network = (hostNumber & 0xffffff00) >>> 0
      broadcast = (network | 255) >>> 0
    }

    for (let candidate = network + 1; candidate < broadcast; candidate += 1) {
      if (candidate !== hostNumber) targets.add(ipv4String(candidate))
    }
  }
  return [...targets]
}

async function inspectWled(host: string, fallbackName = host): Promise<WledDiscoveryResult | null> {
  if (!isPrivateIpv4(host)) return null
  try {
    const response = await fetch(`http://${host}/json/info`, { signal: AbortSignal.timeout(900) })
    if (!response.ok) return null
    const info = (await response.json()) as Record<string, unknown>
    if (typeof info.ver !== 'string' || !info.leds || typeof info.leds !== 'object') return null
    return {
      host,
      name: typeof info.name === 'string' && info.name.trim()
        ? info.name.trim().slice(0, 60)
        : fallbackName.slice(0, 60),
      version: info.ver.slice(0, 40)
    }
  } catch {
    return null
  }
}

async function discoverMdnsDevices(): Promise<WledDiscoveryResult[]> {
  return new Promise((resolve) => {
    const bonjour = new Bonjour()
    const browser = bonjour.find({ type: 'wled', protocol: 'tcp' })
    const found = new Map<string, WledDiscoveryResult>()
    const pending: Promise<void>[] = []

    browser.on('up', (service: Service) => {
      const host = (service.addresses ?? []).find(isPrivateIpv4)
      if (!host) return
      const request = inspectWled(host, service.name).then((device) => {
        if (device) found.set(device.host, device)
      })
      pending.push(request)
    })

    setTimeout(() => {
      browser.stop()
      void Promise.all(pending).then(() => {
        bonjour.destroy()
        resolve([...found.values()])
      })
    }, 2500)
  })
}

async function scanLocalSubnets(): Promise<WledDiscoveryResult[]> {
  const targets = localSubnetTargets()
  const found = new Map<string, WledDiscoveryResult>()
  let nextTarget = 0
  const workerCount = Math.min(64, targets.length)
  await Promise.all(Array.from({ length: workerCount }, async () => {
    while (nextTarget < targets.length) {
      const host = targets[nextTarget++]!
      const device = await inspectWled(host)
      if (device) found.set(device.host, device)
    }
  }))
  return [...found.values()]
}

/** Uses WLED's mDNS announcement, then checks local private subnets as a fallback. */
export async function discoverWledDevices(mdnsOnly = false): Promise<WledDiscoveryResult[]> {
  if (mdnsOnly) return discoverMdnsDevices()
  const [mdnsDevices, subnetDevices] = await Promise.all([
    discoverMdnsDevices(),
    scanLocalSubnets()
  ])
  const found = new Map<string, WledDiscoveryResult>()
  for (const device of [...mdnsDevices, ...subnetDevices]) found.set(device.host, device)
  return [...found.values()].sort((a, b) => a.name.localeCompare(b.name))
}
