import type { Link } from '@shared/schemas/links'
import { deviceManifest, deviceValues } from '@shared/schemas/device-manifest'
export function frame(value: boolean | number | string) {
  const data = Buffer.alloc(20)
  data[0] = 0x33
  if (typeof value === 'boolean') data.set([1, Number(value)], 1)
  else if (typeof value === 'number') data.set([4, value], 1)
  else data.set([5, 13, ...Buffer.from(value.slice(1), 'hex')], 1)
  data[19] = data.reduce((a, b) => a ^ b, 0)
  return data.toString('hex')
}
export function receive(link: Link, line: string) {
  if (line.startsWith('{') && line.length <= 4096) {
    let payload: unknown
    try { payload = JSON.parse(line) } catch { return }
    const manifest = deviceManifest.safeParse(payload)
    if (manifest.success && (link.status === 'connecting' || link.manifest ||
      (link.status === 'ready' && !link.keys && !link.capabilities.includes('led')))) {
      if (link.manifest && link.manifest.id !== manifest.data.id) return
      link.manifest = manifest.data
      link.model = manifest.data.name
      link.capabilities = manifest.data.capabilities
      link.status = 'ready'
      return
    }
    if (link.status === 'ready' && link.manifest) {
      const sample = deviceValues.safeParse(payload)
      if (sample.success) {
        const values = { ...link.values }
        for (const { id } of link.manifest.metrics) {
          if (Object.hasOwn(sample.data.values, id)) values[id] = sample.data.values[id]
        }
        link.values = values
      }
    }
    return
  }
  const pad = /^NEXUS 1 MACROPAD ([1-9]\d{0,2})$/.exec(line)
  if (link.status === 'connecting') {
    if (line === 'NEXUS 1 LED' || pad) {
      link.status = 'ready'
      link.model = pad ? 'Macropad' : 'Arduino · LED'
      link.capabilities = pad ? ['ping', 'keys'] : ['ping', 'led']
      if (pad) link.keys = Number(pad[1])
    }
    return
  }
  if (link.status !== 'ready') return
  const state = /^STATE ([01]) ([01])$/.exec(line)
  if (state && link.capabilities.includes('led')) {
    link.led = state[1] === '1'
    link.blink = state[2] === '1'
  }
  const key = /^KEY (\d{1,3}) (DOWN|UP)$/.exec(line)
  if (key && link.keys && Number(key[1]) < link.keys)
    link.key = { index: Number(key[1]), down: key[2] === 'DOWN' }
  if (line.startsWith('ERR ')) link.error = line.slice(4)
  else if (line === 'PONG' || line.startsWith('ACK ')) link.error = undefined
}
