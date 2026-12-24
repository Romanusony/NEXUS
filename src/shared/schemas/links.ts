import { z } from 'zod'
import { deviceOperation, type DeviceManifest } from './device-manifest'
export const address = z.string().regex(/^[A-F0-9]{12}$/)
export const com = z.string().regex(/^COM[1-9]\d{0,3}$/)
export const light = z.union([
  z.boolean(),
  z.number().int().min(1).max(100),
  z.string().regex(/^#[0-9a-f]{6}$/i)
])
export const linkRequest = z.discriminatedUnion('op', [
  z.object({ op: z.literal('list') }),
  z.object({ op: z.literal('scan') }),
  z.object({ op: z.literal('connect'), id: address }),
  z.object({
    op: z.literal('usb'),
    id: com,
    baud: z.number().int().min(300).max(2000000),
    retry: z.boolean()
  }),
  z.object({ op: z.literal('disconnect'), id: z.union([address, com]) }),
  z.object({ op: z.literal('forget'), id: z.union([address, com]) }),
  z.object({ op: z.literal('light'), id: address, value: light, smooth: z.boolean().optional() }),
  z.object({ op: z.literal('send'), id: com, value: z.string().regex(/^[ -~]{1,63}$/) }),
  z.object({
    op: z.literal('gpio'),
    id: com,
    n: z.number().int().min(0).max(255),
    value: z.union([z.literal(0), z.literal(1)])
  }),
  z.object({ op: z.literal('invoke'), id: com, value: deviceOperation })
])
export type LinkRequest = z.infer<typeof linkRequest>
export interface Link {
  id: string
  transport: 'ble' | 'usb'
  status: 'offline' | 'connecting' | 'ready' | 'error'
  model: string
  capabilities: string[]
  error?: string
  saved?: boolean
  retry?: boolean
  baud?: number
  led?: boolean
  blink?: boolean
  brightness?: number
  manifest?: DeviceManifest
  values?: Record<string, string | number | boolean | null>
  log: string[]
  keys?: number
  key?: { index: number; down: boolean }
}
export const actions = [
  'Raccourci',
  'Application',
  'Fichier',
  'URL',
  'Volume',
  'Multimédia',
  'NEXUS',
  'ESP32',
  'Govee'
] as const
const sequence = z
  .array(z.object({ type: z.enum(actions), value: z.string().trim().min(1).max(512) }))
  .max(32)
export const padProfile = z.object({
  name: z.string().trim().min(1).max(48),
  keys: z
    .array(
      z.object({
        name: z.string().max(48),
        icon: z.string().max(16),
        press: sequence,
        release: sequence
      })
    )
    .min(1)
    .max(128)
})
export type PadProfile = z.infer<typeof padProfile>
