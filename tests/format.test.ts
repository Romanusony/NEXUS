import { describe, expect, it } from 'vitest'
import {
  formatBytes,
  formatPercent,
  formatTime,
  formatUptime
} from '../src/renderer/src/lib/format'

describe('formatBytes', () => {
  it('gère les valeurs nulles ou invalides', () => {
    expect(formatBytes(0)).toBe('0 o')
    expect(formatBytes(-12)).toBe('0 o')
    expect(formatBytes(Number.NaN)).toBe('0 o')
  })

  it('formate les octets, kilo-octets et méga-octets', () => {
    expect(formatBytes(512)).toBe('512 o')
    expect(formatBytes(2048)).toBe('2.0 Ko')
    expect(formatBytes(5 * 1024 * 1024)).toBe('5.0 Mo')
  })
})

describe('formatUptime', () => {
  it('formate les secondes et les minutes', () => {
    expect(formatUptime(45)).toBe('45 s')
    expect(formatUptime(125)).toBe('2 min 5 s')
    expect(formatUptime(7300)).toBe('2 h 1 min')
    expect(formatUptime(90000)).toBe('1 j 1 h')
  })
})

describe('formatPercent', () => {
  it('utilise une décimale sous 10 %', () => {
    expect(formatPercent(2.345)).toBe('2.3 %')
    expect(formatPercent(42.6)).toBe('43 %')
  })
})

describe('formatTime', () => {
  it('produit une heure française sur deux chiffres', () => {
    expect(formatTime(new Date(2026, 0, 1, 9, 5, 7).getTime())).toMatch(/^09:05:07$/)
  })
})
