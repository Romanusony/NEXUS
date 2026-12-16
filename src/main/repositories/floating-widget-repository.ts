import { randomUUID } from 'node:crypto'
import type { NexusDatabase, SqlValue } from '../db/database'
import type { FloatingWidgetRecord } from '@shared/types/floating-widget'
import type { DashboardLayoutItem } from '@shared/types/dashboard'
import { FLOATING_WIDGET_SIZE_LIMITS } from '@shared/constants/widget-sizing'

interface FloatingWidgetRow {
  id: string
  dashboard_id: string
  widget_id: string
  x: number
  y: number
  width: number
  height: number
  opacity: number
  always_on_top: number
  locked: number
  item_json: string
}

function map(row: FloatingWidgetRow): FloatingWidgetRecord {
  return {
    id: row.id,
    dashboardId: row.dashboard_id,
    widgetId: row.widget_id,
    item: JSON.parse(row.item_json) as DashboardLayoutItem,
    x: row.x,
    y: row.y,
    width: row.width,
    height: row.height,
    opacity: row.opacity,
    alwaysOnTop: row.always_on_top === 1,
    locked: row.locked === 1
  }
}

const SELECT = `SELECT f.id, f.dashboard_id, f.widget_id, f.x, f.y, f.width, f.height,
  f.opacity, f.always_on_top, f.locked, d.layout_json AS item_json
  FROM floating_widgets f JOIN dashboards d ON d.id = f.dashboard_id`

export class FloatingWidgetRepository {
  constructor(private readonly db: NexusDatabase) {}

  list(): FloatingWidgetRecord[] {
    return this.db.all<FloatingWidgetRow>(`${SELECT} ORDER BY f.created_at`).flatMap((row) => {
      try {
        const layout = JSON.parse(row.item_json) as DashboardLayoutItem[]
        const item = layout.find((entry) => entry.i === row.widget_id)
        return item ? [map({ ...row, item_json: JSON.stringify(item) })] : []
      } catch {
        return []
      }
    })
  }

  get(id: string): FloatingWidgetRecord | null {
    const row = this.db.get<FloatingWidgetRow>(`${SELECT} WHERE f.id = ?`, id)
    if (!row) return null
    try {
      const layout = JSON.parse(row.item_json) as DashboardLayoutItem[]
      const item = layout.find((entry) => entry.i === row.widget_id)
      if (!item) {
        this.remove(id)
        return null
      }
      return map({ ...row, item_json: JSON.stringify(item) })
    } catch {
      this.remove(id)
      return null
    }
  }

  find(dashboardId: string, widgetId: string): FloatingWidgetRecord | null {
    return (
      this.list().find(
        (widget) => widget.dashboardId === dashboardId && widget.widgetId === widgetId
      ) ?? null
    )
  }

  create(dashboardId: string, item: DashboardLayoutItem): FloatingWidgetRecord {
    const id = randomUUID()
    const now = Date.now()
    this.db.run(
      `INSERT INTO floating_widgets
      (id, dashboard_id, widget_id, x, y, width, height, opacity, created_at, updated_at)
      VALUES (?, ?, ?, 80, 80, ?, ?, 1, ?, ?)`,
      id,
      dashboardId,
      item.i,
      Math.min(
        FLOATING_WIDGET_SIZE_LIMITS.maxWidth,
        Math.max(
          item.type === 'telemetry-chart'
            ? FLOATING_WIDGET_SIZE_LIMITS.chartMinWidth
            : FLOATING_WIDGET_SIZE_LIMITS.minWidth,
          item.w * 70
        )
      ),
      Math.min(
        FLOATING_WIDGET_SIZE_LIMITS.maxHeight,
        Math.max(
          item.type === 'telemetry-chart'
            ? FLOATING_WIDGET_SIZE_LIMITS.chartMinHeight
            : FLOATING_WIDGET_SIZE_LIMITS.minHeight,
          item.h * 50
        )
      ),
      now,
      now
    )
    const created = this.get(id)
    if (!created) throw new Error('Widget flottant introuvable après création.')
    return created
  }

  update(
    id: string,
    patch: Partial<
      Pick<
        FloatingWidgetRecord,
        'x' | 'y' | 'width' | 'height' | 'opacity' | 'alwaysOnTop' | 'locked'
      >
    >
  ): FloatingWidgetRecord | null {
    const columns: Record<string, string> = {
      x: 'x',
      y: 'y',
      width: 'width',
      height: 'height',
      opacity: 'opacity',
      alwaysOnTop: 'always_on_top',
      locked: 'locked'
    }
    const sets: string[] = []
    const values: SqlValue[] = []
    for (const [key, column] of Object.entries(columns)) {
      const value = patch[key as keyof typeof patch]
      if (value !== undefined) {
        sets.push(`${column} = ?`)
        values.push(typeof value === 'boolean' ? Number(value) : value)
      }
    }
    if (sets.length === 0) return this.get(id)
    sets.push('updated_at = ?')
    values.push(Date.now(), id)
    this.db.run(`UPDATE floating_widgets SET ${sets.join(', ')} WHERE id = ?`, ...values)
    return this.get(id)
  }

  remove(id: string): boolean {
    return this.db.run('DELETE FROM floating_widgets WHERE id = ?', id).changes > 0
  }

  /** Remove floating widgets whose backing dashboard widget no longer exists. Returns removed ids. */
  pruneMissing(dashboardId: string, validWidgetIds: string[]): string[] {
    const rows = this.db.all<{ id: string; widget_id: string }>(
      'SELECT id, widget_id FROM floating_widgets WHERE dashboard_id = ?',
      dashboardId
    )
    const valid = new Set(validWidgetIds)
    const removed: string[] = []
    for (const row of rows) {
      if (valid.has(row.widget_id)) continue
      if (this.remove(row.id)) removed.push(row.id)
    }
    return removed
  }

  removeByDashboard(dashboardId: string): string[] {
    const rows = this.db.all<{ id: string }>(
      'SELECT id FROM floating_widgets WHERE dashboard_id = ?',
      dashboardId
    )
    this.db.run('DELETE FROM floating_widgets WHERE dashboard_id = ?', dashboardId)
    return rows.map((row) => row.id)
  }
}
