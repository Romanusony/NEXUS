import { EventEmitter } from 'node:events'
import { PassThrough } from 'node:stream'
import { expect, it, vi } from 'vitest'
import type { Link, LinkRequest } from '../src/shared/schemas/links'
import type { NexusDatabase } from '../src/main/db/database'
import { LocalLinks } from '../src/main/services/local-links'
import { frame } from '../src/main/services/link-protocol'

const mocks = vi.hoisted(() => ({ register: vi.fn(), spawn: vi.fn() }))
vi.mock('electron', () => ({
  app: { isPackaged: false, getAppPath: () => '.' },
  BrowserWindow: { getAllWindows: () => [] }
}))
vi.mock('serialport', () => ({ SerialPort: vi.fn() }))
vi.mock('node:child_process', () => ({ spawn: mocks.spawn, execFile: vi.fn() }))
vi.mock('../src/main/ipc/handle', () => ({ handle: mocks.register }))

it('regroupe les positions pendant une écriture et transmet la dernière après SENT', async () => {
  vi.useFakeTimers()
  const child = Object.assign(new EventEmitter(), {
    stdin: new PassThrough(), stdout: new PassThrough(), stderr: new PassThrough(), kill: vi.fn()
  })
  const writes: string[] = []
  child.stdin.on('data', (data) => writes.push(String(data)))
  mocks.spawn.mockReturnValue(child)
  const id = 'A0B1C2D3E4F5'
  const service = new LocalLinks({
    getSetting: () => JSON.stringify([{ id, retry: true }]),
    setSetting: vi.fn()
  } as unknown as NexusDatabase)
  try {
    service.start()
    const request = mocks.register.mock.calls[0][2] as (input: LinkRequest) => Promise<Link[]>
    child.stdout.write('READY\n')
    await request({ op: 'light', id, value: 20 })
    vi.advanceTimersByTime(65)
    await request({ op: 'light', id, value: 45 })
    await request({ op: 'light', id, value: 91 })
    vi.advanceTimersByTime(250)
    expect(writes).toEqual([frame(20) + '\n'])
    child.stdout.write('SENT\n')
    vi.advanceTimersByTime(65)
    expect(writes).toEqual([frame(20) + '\n', frame(91) + '\n'])
    child.stdout.write('SENT\n')
    const [link] = await request({ op: 'list' })
    expect(link.brightness).toBe(91)
  } finally {
    service.stop()
    child.emit('close')
    vi.useRealTimers()
  }
})
