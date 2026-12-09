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

const clipboardWriteSchema = z.object({ text: z.string().min(1).max(8192) }).strict()

export function registerAppHandlers(
  mqtt: MqttManager,
  broker: BrokerSupervisor,
  mainWindow: MainWindowController
): void {
  handle<{ host: string; on?: boolean; brightness?: number; color?: string }, { ok: boolean }>(
    IPC_CHANNELS.WLED_SET_STATE,
    z.object({
      host: z.string().refine((host) => {
        if (isIP(host) !== 4) return false
        const [a, b] = host.split('.').map(Number)
        return a === 10 || (a === 192 && b === 168) || (a === 172 && b! >= 16 && b! <= 31)
      }, 'Indique une adresse IPv4 privée du réseau local.'),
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
      if (!response.ok) throw new Error(`WLED a répondu HTTP ${response.status}.`)
      return { ok: true }
    }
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
