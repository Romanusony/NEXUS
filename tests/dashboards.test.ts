import { describe, expect, it } from 'vitest'
import { NexusDatabase } from '../src/main/db/database'
import { DashboardRepository } from '../src/main/repositories/dashboard-repository'

describe('dashboards persistence', () => {
  it('creates, lists, updates layout and keeps default uniqueness', () => {
    const db = new NexusDatabase(':memory:')
    const repo = new DashboardRepository(db)

    const a = repo.create({ name: 'Principal', projectId: null, isDefault: true, layout: [] })
    const b = repo.create({ name: 'Second', projectId: null, isDefault: false, layout: [] })

    expect(repo.list().map((d) => d.id)).toEqual([a.id, b.id])

    const layout = [{ i: 'w1', x: 0, y: 0, w: 3, h: 3, type: 'stat-devices', config: { title: 'Appareils' } }]
    const updated = repo.update(a.id, { layout: layout as never })
    expect(updated?.layout).toHaveLength(1)
    expect(updated?.layout[0].i).toBe('w1')

    const madeDefault = repo.update(b.id, { isDefault: true })
    expect(madeDefault?.isDefault).toBe(true)
    const reloadedA = repo.get(a.id)
    expect(reloadedA?.isDefault).toBe(false)

    expect(repo.delete(b.id)).toBe(true)
    expect(repo.get(b.id)).toBeNull()
    db.close()
  })
})
