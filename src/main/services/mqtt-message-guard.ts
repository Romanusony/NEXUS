export class MqttMessageGuard {
  private readonly rateWindows = new Map<string, { startedAt: number; count: number }>()

  parse(raw: Buffer): Record<string, unknown> {
    if (raw.byteLength > 64 * 1024) throw new Error('Payload trop volumineux.')
    const parsed: unknown = JSON.parse(raw.toString('utf8'))
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('Le payload doit être un objet JSON.')
    }
    let keys = 0
    const visit = (value: unknown, depth: number): void => {
      if (depth > 8) throw new Error('Profondeur JSON excessive.')
      if (!value || typeof value !== 'object') return
      for (const [key, child] of Object.entries(value)) {
        keys += 1
        if (keys > 200) throw new Error('Trop de champs dans le payload.')
        if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
          throw new Error('Clé JSON interdite.')
        }
        visit(child, depth + 1)
      }
    }
    visit(parsed, 0)
    return parsed as Record<string, unknown>
  }

  allow(deviceId: string, now = Date.now()): boolean {
    const window = this.rateWindows.get(deviceId)
    if (!window || now - window.startedAt >= 1000) {
      this.rateWindows.set(deviceId, { startedAt: now, count: 1 })
      if (this.rateWindows.size > 2000) {
        for (const [id, value] of this.rateWindows) {
          if (now - value.startedAt > 10_000) this.rateWindows.delete(id)
        }
      }
      return true
    }
    window.count += 1
    return window.count <= 20
  }
}
