import { it, expect } from 'vitest'
import { linkRequest, type Link } from '../src/shared/schemas/links'
import { frame, receive } from '../src/main/services/link-protocol'
function serial(): Link {
  return {
    transport: 'usb',
    id: 'COM8',
    model: 'Port',
    capabilities: [],
    status: 'connecting',
    log: []
  }
}
it('encode les commandes H613D avec remplissage et XOR', () => {
  for (const [input, head, tail] of [
    [true, '330101', '33'],
    [false, '330100', '32'],
    [100, '330464', '53'],
    ['#ff0000', '33050dff0000', 'c4']
  ] as const)
    expect(frame(input)).toBe(head.padEnd(38, '0') + tail)
})
it('refuse les chemins et les injections de ligne', () => {
  expect(linkRequest.safeParse({ op: 'usb', id: 'file', baud: 115200, retry: false }).success).toBe(
    false
  )
  expect(linkRequest.safeParse({ op: 'send', id: 'COM5', value: 'ON\nOFF' }).success).toBe(false)
  expect(linkRequest.safeParse({ op: 'light', id: 'AAAAAAAAAAAA', value: 101 }).success).toBe(false)
})
it('attend une identification et un état distinct de l’accusé de réception', () => {
  const a = serial()
  for (const line of ['PONG', 'STATE 1 1', 'NEXUS 2 LED']) receive(a, line)
  expect(a.status).toBe('connecting')
  receive(a, 'NEXUS 1 LED')
  receive(a, 'ACK ON')
  expect(a.led).toBeUndefined()
  receive(a, 'STATE 0 1')
  expect(a).toMatchObject({ status: 'ready', led: false, blink: true })
  receive(a, 'ERR UNKNOWN')
  expect(a.error).toBe('UNKNOWN')
})
it('isole les cartes et filtre les touches hors limites', () => {
  const a = serial(),
    b = serial()
  receive(a, 'NEXUS 1 MACROPAD 12')
  receive(a, 'KEY 12 DOWN')
  expect(a.key).toBeUndefined()
  receive(a, 'KEY 4 DOWN')
  expect(a.key).toEqual({ index: 4, down: true })
  receive(a, 'KEY 4 UP')
  expect(a.key?.down).toBe(false)
  expect(b.status).toBe('connecting')
})
