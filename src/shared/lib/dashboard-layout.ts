import type { DashboardLayoutItem } from '../types/dashboard'
import { dashboardWidgetSizeLimits } from '../constants/widget-sizing'

export interface GridBox {
  x: number
  y: number
  w: number
  h: number
}

export const DASHBOARD_COLS = 12
const MAX_ROW_SEARCH = 2000

export function boxesOverlap(a: GridBox, b: GridBox): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
}

export function clampBox(
  item: GridBox,
  cols = DASHBOARD_COLS,
  limits?: { minW: number; minH: number; maxW: number; maxH: number }
): GridBox {
  const minW = Math.max(1, limits?.minW ?? 1)
  const minH = Math.max(1, limits?.minH ?? 1)
  const maxW = Math.min(cols, Math.max(minW, limits?.maxW ?? cols))
  const maxH = Math.max(minH, limits?.maxH ?? 40)
  const w = Math.min(Math.max(Math.round(item.w), minW), maxW)
  const h = Math.min(Math.max(Math.round(item.h), minH), maxH)
  const x = Math.min(Math.max(Math.round(item.x), 0), cols - w)
  const y = Math.max(Math.round(item.y), 0)
  return { x, y, w, h }
}

/**
 * Trouve la première position libre (ligne par ligne, de gauche à droite) qui
 * accueille une boîte de taille `w × h` sans chevaucher `occupied`.
 * `preferredX` est tenté en priorité pour conserver la colonne d'origine
 * lors d'une duplication ou d'un déplacement.
 */
export function findFreePosition(
  occupied: GridBox[],
  w: number,
  h: number,
  cols = DASHBOARD_COLS,
  preferredX?: number
): { x: number; y: number } {
  const bottom = occupied.reduce((max, item) => Math.max(max, item.y + item.h), 0)
  const maxY = bottom + h + Math.ceil(occupied.length / Math.max(1, cols)) + 8

  const fits = (x: number, y: number): boolean =>
    !occupied.some((item) => boxesOverlap({ x, y, w, h }, item))

  if (preferredX !== undefined) {
    const x = Math.min(Math.max(Math.round(preferredX), 0), cols - w)
    for (let y = 0; y < Math.min(maxY, MAX_ROW_SEARCH); y += 1) {
      if (fits(x, y)) return { x, y }
    }
  }

  for (let y = 0; y < Math.min(maxY, MAX_ROW_SEARCH); y += 1) {
    for (let x = 0; x <= cols - w; x += 1) {
      if (fits(x, y)) return { x, y }
    }
  }

  return { x: 0, y: bottom }
}

function limitsFor(item: Pick<DashboardLayoutItem, 'type' | 'minW' | 'minH' | 'maxW' | 'maxH'>) {
  const base = dashboardWidgetSizeLimits(item.type)
  return {
    minW: Math.max(item.minW ?? base.minW, base.minW),
    minH: Math.max(item.minH ?? base.minH, base.minH),
    maxW: Math.min(item.maxW ?? base.maxW, base.maxW),
    maxH: Math.max(item.maxH ?? base.maxH, base.maxH)
  }
}

/**
 * Réorganise une grille existante pour garantir l'absence totale de
 * chevauchement, sans compaction verticale : les widgets conservent leur
 * position tant qu'elle est libre et ne sont déplacés que si nécessaire.
 * `priorityId` place l'élément concerné en premier afin qu'un glisser-déposer
 * reste à l'endroit choisi par l'utilisateur.
 */
export function resolveLayoutCollisions<T extends DashboardLayoutItem>(
  items: T[],
  cols = DASHBOARD_COLS,
  priorityId?: string
): T[] {
  const order = items.map((_, index) => index)
  if (priorityId) {
    const priority = items.findIndex((item) => item.i === priorityId)
    if (priority > 0) {
      order.splice(priority, 1)
      order.unshift(priority)
    }
  }

  const accepted: GridBox[] = []
  const placed = new Map<string, GridBox>()

  for (const index of order) {
    const item = items[index]
    if (!item) continue
    const box = clampBox(item, cols, limitsFor(item))
    if (accepted.some((other) => boxesOverlap(box, other))) {
      const free = findFreePosition(accepted, box.w, box.h, cols, box.x)
      const moved = { ...box, x: free.x, y: free.y }
      accepted.push(moved)
      placed.set(item.i, moved)
    } else {
      accepted.push(box)
      placed.set(item.i, box)
    }
  }

  return items.map((item) => {
    const box = placed.get(item.i)
    if (
      box &&
      (item.x !== box.x || item.y !== box.y || item.w !== box.w || item.h !== box.h)
    ) {
      return { ...item, ...box }
    }
    return item
  })
}

/**
 * Calcule l'emplacement d'un nouveau widget : premier emplacement libre de la
 * grille (ou sous les autres si aucune place n'est disponible), jamais en
 * chevauchement.
 */
export function nextWidgetPosition(
  layout: DashboardLayoutItem[],
  w: number,
  h: number,
  cols = DASHBOARD_COLS,
  preferredX?: number
): { x: number; y: number } {
  return findFreePosition(layout, w, h, cols, preferredX)
}
