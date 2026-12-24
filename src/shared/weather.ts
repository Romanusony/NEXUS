import { z } from 'zod'
import { point } from './studio'
export const variables = {
  temperature_2m: ['Température', ' °C'],
  apparent_temperature: ['Ressenti', ' °C'],
  relative_humidity_2m: ['Humidité', ' %'],
  surface_pressure: ['Pression', ' hPa'],
  wind_speed_10m: ['Vent', ' km/h'],
  wind_gusts_10m: ['Rafales', ' km/h'],
  wind_direction_10m: ['Direction', '°'],
  precipitation: ['Précipitations', ' mm'],
  cloud_cover: ['Nuages', ' %'],
  visibility: ['Visibilité', ' m'],
  precipitation_probability: ['Risque de pluie', ' %'],
  wind_speed_80m: ['Vent à 80 m', ' km/h'],
  wind_direction_80m: ['Direction à 80 m', '°']
}
export type Field = keyof typeof variables
export const fields = Object.keys(variables) as Field[]

const series = z.object({ time: z.array(z.string()) }).catchall(z.array(z.number().nullable()))
export type Series = { time: string[] } & Record<string, (number | null)[]>
export const forecastSchema = z.object({
  timezone: z.string(),
  current: z
    .object({
      time: z.string(),
      weather_code: z.number().nullable(),
      is_day: z.number().nullable()
    })
    .catchall(z.number().nullable()),
  hourly: series,
  daily: series
})
export type Weather = {
  current: Record<string, number | null> & { time: string }
  hourly: Series
  daily: Series
  timezone: string
  at: number
  stale: boolean
}
export const weatherRule = z
  .object({
    id: z.string().uuid(),
    place: point,
    enabled: z.boolean(),
    key: z.enum([
      'temperature_2m',
      'wind_speed_10m',
      'wind_gusts_10m',
      'precipitation_probability',
      'precipitation'
    ]),
    below: z.boolean(),
    threshold: z.number(),
    from: z.number().int().min(0).max(23),
    until: z.number().int().min(0).max(24),
    action: z.enum(['Windows', 'Journal', 'Govee']),
    target: z.string().max(12),
    color: z.string().regex(/^#[0-9a-f]{6}$/i)
  })
  .refine(
    (r) => r.from !== r.until && (r.action !== 'Govee' || /^[A-F0-9]{12}$/.test(r.target)),
    'Heures ou bandeau invalides'
  )
export type Rule = z.infer<typeof weatherRule>
export function evaluate(rule: Rule, data: Weather) {
  if (!rule.enabled || data.stale) return
  const hr = Number(data.current.time.slice(11, 13))
  const inside =
    rule.from <= rule.until
      ? hr >= rule.from && hr < rule.until
      : hr >= rule.from || hr < rule.until
  const v = data.hourly[rule.key][currentIndex(data)]
  return v == null ? undefined : inside && (rule.below ? v <= rule.threshold : v >= rule.threshold)
}
export function currentIndex(w: Weather) {
  return w.hourly.time.reduce((i, t, j) => (t <= w.current.time ? j : i), -1)
}
export interface Limits {
  wind: number
  gust: number
  rain: number
  low: number
  high: number
}
export function score(s: Series, i: number, limit: Limits, height = 10) {
  const wind = s['wind_speed_' + height + 'm']?.[i],
    gust = s.wind_gusts_10m[i],
    rain = s.precipitation_probability[i],
    temp = s.temperature_2m[i],
    mm = s.precipitation[i]
  if (wind == null || gust == null || rain == null || temp == null || mm == null) return null
  if (temp < limit.low || temp > limit.high || mm > 0) return 2
  return Math.max(wind / limit.wind, gust / limit.gust, rain / limit.rain)
}
export function best(w: Weather, limit: Limits, height = 10) {
  const start = currentIndex(w),
    s = w.hourly
  if (w.stale || start < 0) return undefined
  const ranks = s.time
    .map((t, i) => ({ i, t, r: score(s, i, limit, height) }))
    .filter(
      ({ i, t, r }) =>
        i >= start &&
        t.slice(0, 10) === w.current.time.slice(0, 10) &&
        s.is_day[i] === 1 &&
        r !== null &&
        r < 1
    )
  return ranks.sort((a, b) => a.r! - b.r!)[0]?.i
}
