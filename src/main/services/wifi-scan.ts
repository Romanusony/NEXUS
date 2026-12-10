import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)

export interface WifiNetwork {
  ssid: string
  signal: number | null
  security: string | null
}

export function parseWifiNetworks(output: string): WifiNetwork[] {
  const bySsid = new Map<string, WifiNetwork>()
  let currentSsid: string | null = null
  let currentSecurity: string | null = null

  for (const rawLine of output.split(/\r?\n/)) {
    const line = rawLine.trim()
    const ssidMatch = line.match(/^SSID\s+\d+\s*:\s*(.*)$/i)
    if (ssidMatch) {
      currentSsid = ssidMatch[1]?.trim() || null
      currentSecurity = null
      if (currentSsid && !bySsid.has(currentSsid)) {
        bySsid.set(currentSsid, { ssid: currentSsid, signal: null, security: null })
      }
      continue
    }
    if (!currentSsid) continue

    const authMatch = line.match(/^(?:Authentication|Authentification)\s*:\s*(.*)$/i)
    if (authMatch) {
      currentSecurity = authMatch[1]?.trim() || null
      const existing = bySsid.get(currentSsid)
      if (existing && !existing.security) existing.security = currentSecurity
      continue
    }

    const signalMatch = line.match(/^Signal\s*:\s*(\d+)\s*%/i)
    if (signalMatch) {
      const signal = Number(signalMatch[1])
      const existing = bySsid.get(currentSsid)
      if (existing && (existing.signal === null || signal > existing.signal)) {
        existing.signal = signal
        if (currentSecurity && !existing.security) existing.security = currentSecurity
      }
    }
  }

  return [...bySsid.values()]
    .filter((network) => network.ssid.length > 0)
    .sort((a, b) => (b.signal ?? -1) - (a.signal ?? -1) || a.ssid.localeCompare(b.ssid))
}

export async function scanWifiNetworks(): Promise<WifiNetwork[]> {
  if (process.platform !== 'win32') {
    throw new Error('Le scan Wi-Fi automatique est disponible uniquement sur Windows.')
  }
  const { stdout } = await execFileAsync('netsh', ['wlan', 'show', 'networks', 'mode=bssid'], {
    windowsHide: true,
    timeout: 10000,
    encoding: 'utf8',
    maxBuffer: 1024 * 1024
  })
  return parseWifiNetworks(stdout)
}
