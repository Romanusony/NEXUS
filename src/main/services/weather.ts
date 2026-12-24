import { z } from 'zod'
import type { Place } from '@shared/studio'
import { fields, forecastSchema, type Weather, type Series } from '@shared/weather'
const cache = new Map<string, { data: unknown; at: number }>()
const inflight = new Map<string, Promise<unknown>>()
export async function cached<T>(url: string, validate: (v: unknown) => T, ttl = 900000) {
  const prev = cache.get(url)
  if (prev && Date.now() - prev.at < ttl) return { data: prev.data as T, at: prev.at, stale: false }
  let req = inflight.get(url)
  if (!req) {
    req = fetch(url, { signal: AbortSignal.timeout(12000), redirect: 'error' })
      .then(async (r) => {
        if (!r.ok) throw Error('Service indisponible · HTTP ' + r.status)
        const data = validate(await r.json())
        if (cache.size >= 80) cache.delete(cache.keys().next().value!)
        cache.set(url, { data, at: Date.now() })
        return data
      })
      .finally(() => inflight.delete(url))
    inflight.set(url, req)
  }
  try {
    return { data: (await req) as T, at: cache.get(url)?.at ?? Date.now(), stale: false }
  } catch (e) {
    if (prev) return { data: prev.data as T, at: prev.at, stale: true }
    throw e
  }
}
const coords = (p: Place) =>
  'latitude=' + p.lat.toFixed(4) + '&longitude=' + p.lon.toFixed(4) + '&timezone=auto'
export async function forecast(p: Place): Promise<Weather> {
  const url =
    'https://api.open-meteo.com/v1/forecast?' +
    coords(p) +
    '&forecast_days=7&current=' +
    [...fields.slice(0, 9), 'is_day', 'weather_code'].join(',') +
    '&hourly=' +
    [...fields, 'is_day', 'weather_code'].join(',') +
    '&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,wind_speed_10m_max'
  const { data, at, stale } = await cached(url, (v) => {
    const w = forecastSchema.parse(v) as unknown as Weather
    if (
      !w.daily.time.length ||
      !w.hourly.time.length ||
      fields.some((k) => w.hourly[k]?.length !== w.hourly.time.length) ||
      !w.hourly.is_day ||
      !w.hourly.weather_code ||
      !w.daily.temperature_2m_max ||
      !w.daily.temperature_2m_min ||
      !w.daily.precipitation_probability_max ||
      !w.hourly.time.some((t) => t <= w.current.time)
    )
      throw Error('Prévision incomplète.')
    return w
  })
  return { ...data, at, stale }
}
export async function archive(p: Place, year: number) {
  const endDate = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10)
  const end = year + '-12-31'
  if (year + '-01-01' > endDate) throw Error('Année indisponible.')
  const r = await cached(
    'https://archive-api.open-meteo.com/v1/archive?' +
      coords(p) +
      '&start_date=' +
      year +
      '-01-01&end_date=' +
      (end > endDate ? endDate : end) +
      '&daily=temperature_2m_mean,temperature_2m_min,temperature_2m_max,precipitation_sum,wind_speed_10m_max',
    (v) => forecastSchema.shape.daily.parse(z.object({ daily: z.unknown() }).parse(v).daily),
    86400000
  )
  return r.data as unknown as Series
}
export async function search(query: string) {
  const q = encodeURIComponent(query)
  const [fr, world] = await Promise.allSettled([
    cached('https://data.geopf.fr/geocodage/search?limit=4&q=' + q, (v) =>
      z
        .object({
          features: z.array(
            z.object({
              properties: z.object({ label: z.string() }),
              geometry: z.object({ coordinates: z.array(z.number()) })
            })
          )
        })
        .parse(v)
        .features.map((f) => ({
          name: f.properties.label,
          lat: f.geometry.coordinates[1],
          lon: f.geometry.coordinates[0]
        }))
    ),
    cached('https://geocoding-api.open-meteo.com/v1/search?count=5&language=fr&name=' + q, (v) =>
      (
        z
          .object({
            results: z
              .array(
                z.object({
                  name: z.string(),
                  admin1: z.string().optional(),
                  country: z.string().optional(),
                  latitude: z.number(),
                  longitude: z.number()
                })
              )
              .optional()
          })
          .parse(v).results ?? []
      ).map((r) => ({
        name: [r.name, r.admin1, r.country].filter(Boolean).join(', '),
        lat: r.latitude,
        lon: r.longitude
      }))
    )
  ])
  if (fr.status === 'rejected' && world.status === 'rejected')
    throw Error('Recherche indisponible.')
  return [world, fr].flatMap((x) => (x.status === 'fulfilled' ? x.value.data : []))
}
export async function radar() {
  const r = await cached(
    'https://api.rainviewer.com/public/weather-maps.json',
    (v) =>
      z
        .object({
          host: z.literal('https://tilecache.rainviewer.com'),
          radar: z.object({
            past: z.array(
              z.object({ time: z.number(), path: z.string().regex(/^\/v2\/radar\/[0-9a-f]+$/) })
            )
          })
        })
        .parse(v),
    300000
  )
  return r.data.radar.past.map((f) => ({
    time: f.time * 1000,
    url: r.data.host + f.path + '/256/{z}/{x}/{y}/2/1_1.png'
  }))
}
export async function grid(points: Place[], timezone: string) {
  const url =
    'https://api.open-meteo.com/v1/forecast?latitude=' +
    points.map((p) => p.lat.toFixed(4)).join(',') +
    '&longitude=' +
    points.map((p) => p.lon.toFixed(4)).join(',') +
    '&timezone=' +
    encodeURIComponent(timezone) +
    '&hourly=temperature_2m,wind_speed_10m,wind_speed_80m,wind_direction_10m,wind_direction_80m,wind_gusts_10m,precipitation,cloud_cover,visibility'
  const { data, stale } = await cached(url, (v) =>
    z
      .array(z.object({ hourly: forecastSchema.shape.hourly }))
      .length(8)
      .parse(v)
  )
  if (stale) throw Error('Grille indisponible.')
  return data.map((w, i) => ({ ...points[i], hourly: w.hourly as unknown as Series }))
}
