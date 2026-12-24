import { z } from 'zod'
export const point = z.object({
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
  name: z.string().min(1).max(160)
})
export type Place = z.infer<typeof point>
export const pinSchema = z.object({
  n: z.number().int().min(0).max(255),
  mode: z.enum(['in', 'out']),
  value: z.union([z.literal(0), z.literal(1)]),
  analog: z.number().optional(),
  pwm: z.number().optional(),
  writable: z.boolean().default(false)
})
export type Pin = z.infer<typeof pinSchema>
export interface Row {
  t: number
  values: Record<string, number>
  line?: string
  seq?: number
}
export function identifyUSB(p: { vendorId: string | null; manufacturer: string | null }) {
  const vid = p.vendorId?.toLowerCase()
  if (vid === '303a') return 'Espressif · ESP32 probable'
  if (vid === '2341' || vid === '2a03' || /arduino/i.test(p.manufacturer ?? '')) return 'Arduino'
  if (vid === '1a86' || vid === '10c4' || vid === '0403')
    return 'Pont USB série · carte à identifier'
  return p.manufacturer || 'Appareil inconnu'
}
export function parseLine(text: string): Record<string, number> {
  const s = text.trim()
  if (s.startsWith('{')) {
    try {
      const o = JSON.parse(s)
      if (o.type && !['telemetry', 'values', 'sample'].includes(o.type)) return {}
      return Object.fromEntries(
        Object.entries(o.values ?? o)
          .filter(
            ([k, v]) =>
              /^[\w.-]{1,48}$/.test(k) && !['schema', 'seq', 'ts'].includes(k) && Number.isFinite(v)
          )
          .slice(0, 16)
      ) as Record<string, number>
    } catch {
      return {}
    }
  }
  const values: Record<string, number> = {}
  for (const part of s
    .replace(/\s*([:=])\s*/g, '$1')
    .split(/[\s,;]+/)
    .slice(0, 16)) {
    const m = /^(?:([\w.-]{1,48})[:=])?([-+]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)$/i.exec(part)
    if (!m || !Number.isFinite(+m[2])) return {}
    values[m[1] || 'CH' + (Object.keys(values).length + 1)] = +m[2]
  }
  return values
}
export function gpioFrame(s: string) {
  if (!s.startsWith('{') || !s.includes('gpio')) return
  try {
    return z
      .object({ type: z.literal('gpio'), schema: z.literal(1), pins: z.array(pinSchema).max(128) })
      .parse(JSON.parse(s)).pins
  } catch {
    return
  }
}
export function writable(pins: Pin[] | undefined, n: number) {
  const match = pins?.filter((p) => p.n === n)
  return match?.length === 1 && match[0].mode === 'out' && match[0].writable
}
