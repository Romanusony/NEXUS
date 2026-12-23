import { EventEmitter } from 'node:events'
import { afterEach, expect, it, vi } from 'vitest'
import { LocalLinks } from '../src/main/services/local-links'
import type { NexusDatabase } from '../src/main/db/database'
import type { Link, LinkRequest } from '../src/shared/schemas/links'
const { register, ports } = vi.hoisted(() => ({
  register: vi.fn(),
  ports: [] as Array<EventEmitter & { write: ReturnType<typeof vi.fn> }>
}))
vi.mock('../src/main/ipc/handle', () => ({ handle: register }))
vi.mock('electron', () => ({ BrowserWindow: { getAllWindows: () => [] } }))
vi.mock('serialport', () => ({
  SerialPort: class extends EventEmitter {
    isOpen = true
    write = vi.fn()
    constructor() {
      super()
      ports.push(this)
    }
    open(callback: () => void) {
      callback()
    }
    close() {
      this.isOpen = false
      this.emit('close')
    }
  }
}))
afterEach(() => {
  vi.useRealTimers()
  ports.length = 0
  register.mockClear()
})
it('teste deux sessions série isolées, les lignes fragmentées, délais et reconnexions', async () => {
  vi.useFakeTimers()
  const service = new LocalLinks({ getSetting: () => null, setSetting: vi.fn() } as unknown as NexusDatabase)
  service.start()
  const request = register.mock.calls[0][2] as (input: LinkRequest) => Promise<Link[]>
  const [a] = await request({ op: 'usb', id: 'COM8', baud: 115200, retry: true })
  const [, b] = await request({ op: 'usb', id: 'COM9', baud: 115200, retry: true })
  const data = (text: string) => ports[0].emit('data', Buffer.from(text))
  await expect(request({ op: 'send', id: a.id, value: 'ON' })).rejects.toThrow()
  vi.advanceTimersByTime(2200)
  expect(ports[0].write.mock.calls[0][0]).toBe('HELLO NEXUS 1\n')
  data('NEXUS 1 L')
  expect(a.status).toBe('connecting')
  data('ED\r\nSTATE 0 0\r\n')
  expect(a.led).toBe(false)
  await request({ op: 'send', id: a.id, value: 'ON' })
  data('ACK ON\n')
  expect(a.led).toBeUndefined()
  data('STATE 1 0\n')
  expect(a.led).toBe(true)
  vi.advanceTimersByTime(4500)
  expect(b.status).toBe('ready')
  expect(b.model).toBe('Appareil USB générique')
  expect(a.status).toBe('ready')
  ports[0].emit('close')
  expect(a.led).toBeUndefined()
  vi.advanceTimersByTime(2000)
  expect(ports).toHaveLength(3)
  await request({ op: 'disconnect', id: a.id })
  vi.advanceTimersByTime(60000)
  expect(ports).toHaveLength(3)
  service.stop()
})

it('déclare une carte personnalisée, limite les mesures et valide les opérations USB', async () => {
  vi.useFakeTimers()
  const service = new LocalLinks({
    getSetting: () => null,
    setSetting: vi.fn()
  } as unknown as NexusDatabase)
  service.start()
  const request = register.mock.calls[0][2] as (input: LinkRequest) => Promise<Link[]>
  const [link] = await request({ op: 'usb', id: 'COM8', baud: 115200, retry: false })
  vi.advanceTimersByTime(2200)
  const line = Buffer.from(JSON.stringify({
    type: 'manifest', schema: 1, id: 'fan-1', name: 'Ventilateur été', projectType: 'fan',
    firmware: '1.0', metrics: [{ id: 'rpm', label: 'Vitesse', unit: 'tr/min' }],
    commands: [{ id: 'start', label: 'Démarrer' }],
    settings: [{ id: 'target', label: 'Consigne', kind: 'number' }],
    widgets: [{ kind: 'value', metric: 'rpm' }]
  }) + '\n')
  const split = line.indexOf(Buffer.from('é')) + 1
  ports[0].emit('data', line.subarray(0, split))
  ports[0].emit('data', line.subarray(split))
  expect(link.manifest?.name).toBe('Ventilateur été')
  expect(link.status).toBe('ready')
  ports[0].emit('data', Buffer.from('{"type":"telemetry","values":{"rpm":1200,"unknown":12}}\n'))
  expect(link.values).toEqual({ rpm: 1200 })
  await expect(request({ op: 'invoke', id: link.id, value: { type: 'command', id: 'other' } })).rejects.toThrow()
  await expect(request({ op: 'invoke', id: link.id, value: { type: 'setting', id: 'target', value: true } })).rejects.toThrow()
  await request({ op: 'invoke', id: link.id, value: { type: 'command', id: 'start' } })
  expect(ports[0].write.mock.calls.at(-1)?.[0]).toBe('{"schema":1,"type":"command","id":"start"}\n')
  service.stop()
})
