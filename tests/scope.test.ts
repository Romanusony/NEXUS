import { it, expect } from 'vitest'
import { Scope } from '../src/main/services/scope'
import { identifyUSB, parseLine } from '../src/shared/studio'
it('reconnaît le fabricant sans inventer la carte derrière un pont', () => {
  expect(identifyUSB({ vendorId: '303A', manufacturer: null })).toContain('ESP32')
  expect(identifyUSB({ vendorId: '1a86', manufacturer: null })).toContain('identifier')
})
it('sépare voies numériques, métadonnées et messages', () => {
  expect(parseLine('temp: 12.5, rpm=-3e2')).toEqual({ temp: 12.5, rpm: -300 })
  expect(parseLine('0 4')).toEqual({ CH1: 0, CH2: 4 })
  expect(parseLine('{"type":"telemetry","values":{"t":4,"alarm":true}}')).toEqual({ t: 4 })
  expect(parseLine('STATE 0 1')).toEqual({})
})
it('refuse les entrées, les sorties expirées ou déconnectées', () => {
  const s = new Scope(),
    id = 'COM1'
  const line =
    '← ' +
    JSON.stringify({
      type: 'gpio',
      schema: 1,
      pins: [
        { n: 2, mode: 'in', value: 1, writable: true },
        { n: 3, mode: 'out', value: 1, writable: true }
      ]
    })
  s.receive(id, line)
  expect(() => s.write(id, 2, 0)).toThrow()
  expect(s.write(id, 3, 0)).toContain('gpio_write')
  s.disconnect(id)
  expect(() => s.write(id, 3, 0)).toThrow()
  s.receive(id, line, Date.now() - 12000)
  expect(() => s.write(id, 3, 0)).toThrow()
})
