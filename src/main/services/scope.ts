import { gpioFrame, parseLine, writable, type Row, type Pin } from '@shared/studio'
export class Scope {
  private streams = new Map<string, { rows: Row[]; pins: Pin[]; seen: number }>()
  private seq = 0
  onSample?: (port: string, row: Row) => void
  receive(port: string, line: string, t = Date.now()) {
    const stream = this.streams.get(port) ?? { rows: [] as Row[], pins: [] as Pin[], seen: 0 }
    const pins = line.startsWith('← ') ? gpioFrame(line.slice(2)) : undefined
    if (pins) {
      stream.pins = pins
      stream.seen = t
    }
    const row = {
      line,
      t,
      seq: ++this.seq,
      values: line.startsWith('← ') ? parseLine(line.slice(2)) : {}
    }
    if (Object.keys(row.values).length) this.onSample?.(port, row)
    stream.rows.push(row)
    if (stream.rows.length > 2048) stream.rows.splice(0, 256)
    this.streams.set(port, stream)
  }
  read(port: string, after: number) {
    const s = this.streams.get(port)
    return {
      rows: s?.rows.filter((r) => r.seq! > after).slice(-600) ?? [],
      pins: s && Date.now() - s.seen < 10000 ? s.pins : []
    }
  }
  disconnect(port: string) {
    const s = this.streams.get(port)
    if (s) s.pins = []
  }
  write(port: string, n: number, value: 0 | 1) {
    if (!writable(this.read(port, this.seq).pins, n))
      throw Error('Sortie non autorisée ou état expiré.')
    return JSON.stringify({ schema: 1, type: 'gpio_write', n, value })
  }
}
