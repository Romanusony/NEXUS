import { afterEach, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import {
  best,
  currentIndex,
  evaluate,
  score,
  weatherRule,
  type Weather
} from '../src/shared/weather'
import { forecast, cached, radar } from '../src/main/services/weather'
import { Pairing, privateIP, Remote } from '../src/main/services/remote'
import { mobile } from '../src/main/services/mobile'
import { fits, inspectImage } from '../src/main/services/flasher'
import { action } from '../src/shared/actions'
import { request } from 'node:https'
import type { LocalLinks } from '../src/main/services/local-links'
import type { DeviceRepository } from '../src/main/repositories/device-repository'
vi.mock('electron', () => ({ app: {}, dialog: {} }))
afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})
const limits = { low: 5, high: 35, wind: 20, gust: 30, rain: 40 }
const testWeather = {
  current: { time: '2026-03-01T10:15' },
  hourly: {
    time: ['2026-03-01T09:00', '2026-03-01T10:00', '2026-03-01T11:00'],
    temperature_2m: [19, 20, 20],
    wind_speed_10m: [0, 14, 10],
    wind_gusts_10m: [0, 20, 12],
    precipitation_probability: [0, 30, 20],
    precipitation: [0, 0, 0],
    is_day: [1, 1, 1]
  },
  stale: false
} as unknown as Weather
const place = { lat: 48, lon: 2, name: 'Fixture' }
it('classe les heures restantes sans inventer les mesures absentes', () => {
  expect(currentIndex(testWeather)).toBe(1)
  expect(best(testWeather, limits)).toBe(2)
  expect(best({ ...testWeather, stale: true }, limits)).toBeUndefined()
  expect(score(testWeather.hourly, 2, limits, 80)).toBeNull()
  expect(best(testWeather, { ...limits, rain: 10 })).toBeUndefined()
})
it('respecte le lieu, les plages de nuit et les seuils inclusifs', () => {
  const r = weatherRule.parse({
    id: crypto.randomUUID(),
    enabled: true,
    place,
    key: 'precipitation_probability',
    below: false,
    threshold: 30,
    from: 23,
    until: 11,
    action: 'Journal',
    target: '',
    color: '#aabbcc'
  })
  expect(evaluate(r, testWeather)).toBe(true)
  expect(evaluate({ ...r, until: 10 }, testWeather)).toBe(false)
  expect(evaluate(r, { ...testWeather, stale: true })).toBeUndefined()
})
it('refuse une prévision incomplète et une origine radar non autorisée', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response('{}'))
  )
  await expect(forecast(place)).rejects.toThrow()
  await expect(radar()).rejects.toThrow()
})
it('mutualise les requêtes météo puis signale les données périmées hors ligne', async () => {
  vi.useFakeTimers()
  const get = vi
    .fn()
    .mockResolvedValueOnce(new Response('42'))
    .mockRejectedValueOnce(Error('hors ligne'))
  vi.stubGlobal('fetch', get)
  const call = () => cached('https://test.invalid', Number, 500)
  await Promise.all([call(), call()])
  expect(get).toHaveBeenCalledTimes(1)
  vi.advanceTimersByTime(600)
  expect(await call()).toMatchObject({ stale: true, data: 42 })
})
it('refuse les firmwares tronqués ou trop grands pour la partition', () => {
  expect(() => inspectImage(Buffer.alloc(1024))).toThrow()
  const bin = Buffer.alloc(304)
  bin[0] = 0xe9
  bin[1] = 1
  bin.writeUInt32LE(256, 28)
  bin.writeUInt32LE(0xabcd5432, 32)
  bin[303] = bin.subarray(32, 288).reduce((a, b) => a ^ b, 239)
  expect(inspectImage(bin)).toBe('esp32')
  bin[80] = 2
  expect(() => inspectImage(bin)).toThrow()
  const tab = Buffer.alloc(32)
  tab.writeUInt16LE(0x50aa)
  tab.writeUInt32LE(65536, 4)
  tab.writeUInt32LE(1024, 8)
  expect(fits(tab, 1025)).toBe(false)
  expect(fits(tab, 512)).toBe(true)
  expect(action.safeParse({ op: 'flash', cmd: 'usb', port: 'COM1 & other' }).success).toBe(false)
})
it('conserve les tailles du N original', () => {
  const ico = readFileSync('build/icon.ico')
  expect(ico.equals(readFileSync('assets/branding/app-icon/nexus.ico'))).toBe(true)
  expect(Array.from({ length: ico.readUInt16LE(4) }, (_, i) => ico[6 + i * 16] || 256)).toEqual(
    expect.arrayContaining([16, 32, 48, 256])
  )
})
it('associe une fois, expire et révoque un téléphone', () => {
  vi.useFakeTimers()
  const p = new Pairing(),
    code = p.issue(),
    token = p.redeem(code, 'iPhone')!
  expect(p.valid(token)).toBe(true)
  expect(p.redeem(code, 'second')).toBeUndefined()
  p.revoke(p.list()[0].id)
  expect(p.valid(token)).toBe(false)
  const expired = p.issue()
  vi.advanceTimersByTime(121000)
  expect(p.redeem(expired, 'iPhone')).toBeUndefined()
  expect(privateIP('8.8.8.8')).toBe(false)
  expect(privateIP('192.168.1.1')).toBe(true)
  expect(mobile).toContain('width=device-width')
})
it('teste HTTPS et les droits Remote sur la boucle locale avec appareils simulés', async () => {
  const l = { snapshot: () => [], run: vi.fn() } as unknown as LocalLinks
  const remote = new Remote(l, { list: () => [] } as unknown as DeviceRepository, () => 'Test')
  const ip = '127.0.0.1'
  try {
    const ca = await remote['start'](ip)
    const post = (path: string, body: unknown, token = '') =>
      new Promise<{ status: number; data: Record<string, string> }>((ok, reject) => {
        const r = request(
          'https://127.0.0.1:47831/' + path,
          {
            method: 'POST',
            ca,
            headers: {
              'Content-Type': 'application/json',
              Origin: 'https://127.0.0.1:47831',
              Authorization: 'Bearer ' + token
            }
          },
          (res) => {
            let data = ''
            res.on('data', (d) => (data += d))
            res.on('end', () => ok({ status: res.statusCode!, data: JSON.parse(data) }))
          }
        )
        r.on('error', reject)
        r.end(JSON.stringify(body))
      })
    expect((await post('data', {})).status).toBe(401)
    const r = await remote.run({ op: 'remote', cmd: 'pair' })
    expect(r.qr).toContain('data:image/png')
    const code = remote['pairing'].issue()
    const response = await post('pair', { code })
    expect(response.status).toBe(200)
    expect((await post('data', {}, response.data.token)).data.weather).toBe('Test')
    expect((await post('pair', { code })).status).toBe(401)
    await remote.run({ op: 'remote', cmd: 'revoke', id: remote['pairing'].list()[0].id })
    expect((await post('data', {}, response.data.token)).status).toBe(401)
  } finally {
    remote.stop()
  }
}, 15000)
