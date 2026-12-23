import { describe, expect, it } from 'vitest'
import type { DashboardLayoutItem } from '../src/shared/types/dashboard'
import {
  boxesOverlap,
  nextWidgetPosition,
  resolveLayoutCollisions
} from '../src/shared/lib/dashboard-layout'

function item(i: string, x: number, y: number, w: number, h: number): DashboardLayoutItem {
  return {
    i,
    x,
    y,
    w,
    h,
    type: 'stat-devices',
    config: {}
  }
}

function assertNoOverlap(layout: DashboardLayoutItem[]): void {
  for (let a = 0; a < layout.length; a += 1) {
    for (let b = a + 1; b < layout.length; b += 1) {
      expect(boxesOverlap(layout[a], layout[b]), `${layout[a].i} vs ${layout[b].i}`).toBe(false)
    }
  }
}

describe('dashboard layout anti-overlap', () => {
  it('place un nouveau widget dans le premier emplacement libre', () => {
    const layout = [
      item('a', 0, 0, 5, 5),
      item('b', 5, 0, 3, 3),
      item('c', 8, 0, 3, 3),
      item('d', 5, 3, 6, 6)
    ]
    const pos = nextWidgetPosition(layout, 3, 3)
    expect(boxesOverlap({ ...pos, w: 3, h: 3 }, layout[0])).toBe(false)
    assertNoOverlap([...layout, item('new', pos.x, pos.y, 3, 3)])
    expect(pos).toEqual({ x: 0, y: 5 })
  })

  it('place plusieurs widgets successifs sans jamais les superposer', () => {
    let layout: DashboardLayoutItem[] = []
    for (let n = 0; n < 20; n += 1) {
      const pos = nextWidgetPosition(layout, 3, 3)
      layout = [...layout, item(`w${n}`, pos.x, pos.y, 3, 3)]
      assertNoOverlap(layout)
    }
  })

  it('répare une grille héritée contenant des chevauchements', () => {
    const legacy = [
      item('a', 0, 0, 5, 5),
      item('b', 2, 2, 4, 4),
      item('c', 2, 2, 3, 3),
      item('d', 0, 0, 2, 2)
    ]
    const resolved = resolveLayoutCollisions(legacy)
    expect(resolved).toHaveLength(4)
    assertNoOverlap(resolved)
    expect(resolved[0]).toMatchObject({ x: 0, y: 0, w: 5, h: 5 })
  })

  it('conserve la position cible de l’élément déplacé en priorité', () => {
    const layout = [
      item('a', 0, 0, 4, 4),
      item('b', 8, 0, 3, 3),
      item('c', 0, 4, 4, 4)
    ]
    const moved = resolveLayoutCollisions(
      [layout[0], layout[1], { ...layout[2], x: 1, y: 1 }],
      12,
      'c'
    )
    expect(moved.find((entry) => entry.i === 'c')).toMatchObject({ x: 1, y: 1 })
    assertNoOverlap(moved)
  })

  it('contraint les dimensions dans les limites de la grille', () => {
    const resolved = resolveLayoutCollisions([item('a', 10, 0, 99, 99)])
    expect(resolved[0]).toMatchObject({ x: 0, y: 0, w: 12 })
    expect(resolved[0].h).toBeLessThanOrEqual(40)
  })
})
