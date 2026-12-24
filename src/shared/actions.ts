import { z } from 'zod'
import { point, type Place, type Row } from './studio'
import { weatherRule, type Rule, type Series, type Weather } from './weather'
import { com } from './schemas/links'
export const action = z.discriminatedUnion('op', [
  z.object({ op: z.literal('forecast'), place: point, compare: z.boolean().optional() }),
  z.object({
    op: z.literal('grid'),
    points: z.array(point).length(8),
    timezone: z.string().regex(/^[A-Za-z0-9_+\-/]{1,60}$/)
  }),
  z.object({ op: z.literal('radar') }),
  z.object({ op: z.literal('search'), q: z.string().trim().min(2).max(120) }),
  z.object({ op: z.literal('archive'), place: point, year: z.number().int().min(1940).max(2100) }),
  z.object({ op: z.literal('rules'), save: z.array(weatherRule).max(20).optional() }),
  z.object({
    op: z.literal('history'),
    ids: z.array(z.string().max(80)).max(8),
    hours: z.number().int().min(1).max(8784),
    interval: z.number().int().min(0).max(3600).optional()
  }),
  z.object({
    op: z.literal('remote'),
    cmd: z.enum(['status', 'start', 'stop', 'pair', 'revoke']),
    id: z.string().max(64).optional()
  }),
  z.object({
    op: z.literal('flash'),
    cmd: z.enum(['import', 'usb', 'ota', 'status', 'probe']),
    port: com.optional(),
    ip: z.string().ipv4().optional(),
    ticket: z.string().uuid().optional(),
    token: z
      .string()
      .regex(/^[A-Za-z0-9._-]{12,128}$/)
      .optional()
  }),
  z.object({ op: z.literal('pausePort'), id: com, paused: z.boolean() }),
  z.object({ op: z.literal('summary') })
])
export interface RemoteStatus {
  addresses: string[]
  url?: string
  qr?: string
  fingerprint?: string
  phones: { id: string; name: string }[]
}
export interface FlashStatus {
  ticket?: string
  chip?: string
  file?: string
  log: string[]
  busy: boolean
  progress: number
}
export interface Responses {
  grid: Array<{ lat: number; lon: number; hourly: Series }>
  forecast: Weather
  archive: Series
  radar: { time: number; url: string }[]
  search: Place[]
  rules: { rules: Rule[]; events: string[] }
  history: {
    latency: Record<string, number>
    rows: Row[]
    interval: number
    events: string[]
    sources: string[]
  }
  remote: RemoteStatus
  flash: FlashStatus
  summary: string
  pausePort: boolean
}
export type Action = z.infer<typeof action>
export type RequestOf<K> = Extract<Action, { op: K }>
