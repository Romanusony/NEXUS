import type { DashboardLayoutItem } from './dashboard'

export interface FloatingWidgetRecord {
  id: string
  dashboardId: string
  widgetId: string
  item: DashboardLayoutItem
  x: number
  y: number
  width: number
  height: number
  opacity: number
  alwaysOnTop: boolean
  locked: boolean
}
