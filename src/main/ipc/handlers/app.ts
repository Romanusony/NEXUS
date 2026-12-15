import { IPC_CHANNELS } from '@shared/constants/channels'
import type { AppInfo, DiagnosticsInfo } from '@shared/types/ipc'
import { z } from 'zod'
import { isIP } from 'node:net'
import { clipboard } from 'electron'
import { handle } from '../handle'
import { getAppInfo } from '../../services/app-info-service'
import { getDiagnostics } from '../../services/diagnostics-service'
import type { MqttManager } from '../../services/mqtt-manager'
import type { BrokerSupervisor } from '../../mqtt/broker-supervisor'
import type { MainWindowController } from '../../windows/main-window'
import type { UpdateService } from '../../services/update-service'
import { discoverWledDevices } from '../../services/wled-discovery-service'
import { scanWifiNetworks } from '../../services/wifi-scan'

const clipboardWriteSchema = z.object({ text: z.string().min(1).max(8192) }).strict()
const privateWledHostSchema = z.string().refine((host) => {
  if (isIP(host) !== 4) return false
  const [a, b] = host.split('.').map(Number)
  return a === 10 || (a === 192 && b === 168) || (a === 172 && b! >= 16 && b! <= 31)
}, "Indique une adresse IPv4 privee du reseau local.")

export function registerAppHandlers(
  mqtt: MqttManager,
  broker: BrokerSupervisor,
  mainWindow: MainWindowController,
  updates: UpdateService
): void {
  handle<{ host: string; on?: boolean; brightness?: number; color?: string }, { ok: boolean }>(
    IPC_CHANNELS.WLED_SET_STATE,
    z.object({
      host: privateWledHostSchema,
      on: z.boolean().optional(),
      brightness: z.number().int().min(0).max(255).optional(),
      color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional()
    }).strict(),
    async ({ host, on, brightness, color }) => {
      const state: Record<string, unknown> = {}
      if (on !== undefined) state.on = on
      if (brightness !== undefined) state.bri = brightness
      if (color) state.seg = [{ col: [[1, 3, 5].map((start) => Number.parseInt(color.slice(start, start + 2), 16))] }]
      const response = await fetch(`http://${host}/json/state`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify(state), signal: AbortSignal.timeout(4000)
      })
      if (!response.ok) throw new Error(`WLED a repondu HTTP ${response.status}.`)
      return { ok: true }
    }
  )
  handle<{ host: string }, { presets: Array<{ id: number; name: string }> }>(
    IPC_CHANNELS.WLED_GET_PRESETS,
    z.object({ host: privateWledHostSchema }).strict(),
    async ({ host }) => {
      const response = await fetch(`http://${host}/presets.json`, { signal: AbortSignal.timeout(4000) })
      if (!response.ok) throw new Error(`WLED a repondu HTTP ${response.status}.`)
      const raw = (await response.json()) as unknown
      if (!raw || typeof raw !== 'object') return { presets: [] }
      const presets = Object.entries(raw as Record<string, unknown>)
        .flatMap(([key, value]) => {
          const id = Number(key)
          if (!Number.isInteger(id) || id < 1) return []
          const name = value && typeof value === 'object' && typeof (value as { n?: unknown }).n === 'string'
            ? ((value as { n: string }).n.trim() || `Preset ${id}`)
            : `Preset ${id}`
          return [{ id, name }]
        })
        .sort((a, b) => a.id - b.id)
      return { presets }
    }
  )
  handle<{ host: string; presetId: number }, { ok: boolean }>(
    IPC_CHANNELS.WLED_APPLY_PRESET,
    z.object({ host: privateWledHostSchema, presetId: z.number().int().min(1).max(250) }).strict(),
    async ({ host, presetId }) => {
      const response = await fetch(`http://${host}/json/state`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ps: presetId }), signal: AbortSignal.timeout(4000)
      })
      if (!response.ok) throw new Error(`WLED a repondu HTTP ${response.status}.`)
      return { ok: true }
    }
  )
  handle<undefined, Awaited<ReturnType<typeof discoverWledDevices>>>(
    IPC_CHANNELS.WLED_DISCOVER,
    null,
    () => discoverWledDevices()
  )
  handle<undefined, Awaited<ReturnType<typeof scanWifiNetworks>>>(
    IPC_CHANNELS.WIFI_SCAN,
    null,
    () => scanWifiNetworks()
  )
  handle<undefined, AppInfo>(IPC_CHANNELS.APP_GET_INFO, null, () => getAppInfo())
  handle<undefined, { shown: boolean }>(IPC_CHANNELS.APP_SHOW_MAIN, null, () => {
    mainWindow.show()
    return { shown: true }
  })
  handle<undefined, { ready: boolean }>(IPC_CHANNELS.APP_RENDERER_READY, null, () => {
    mainWindow.markRendererReady()
    return { ready: true }
  })
  handle<undefined, { update: Awaited<ReturnType<UpdateService['check']>> }>(
    IPC_CHANNELS.APP_CHECK_UPDATE,
    null,
    async () => ({ update: await updates.check() })
  )
  handle<undefined, { started: boolean }>(IPC_CHANNELS.APP_DOWNLOAD_UPDATE, null, async () => {
    await updates.downloadAndInstall((progress) =>
      mainWindow.send(IPC_CHANNELS.APP_UPDATE_PROGRESS, progress)
    )
    return { started: true }
  })
  handle<undefined, DiagnosticsInfo>(IPC_CHANNELS.DIAGNOSTICS_GET, null, () =>
    getDiagnostics(mqtt, broker)
  )
  handle<{ text: string }, null>(
    IPC_CHANNELS.CLIPBOARD_WRITE_TEXT,
    clipboardWriteSchema,
    ({ text }) => {
      clipboard.writeText(text)
      return null
    }
  )
}
