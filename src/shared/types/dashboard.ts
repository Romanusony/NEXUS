export type {
  DashboardWidgetConfig,
  DashboardWidgetType
} from '../schemas/dashboard'

import type { DashboardWidgetConfig, DashboardWidgetType } from '../schemas/dashboard'

export interface DashboardLayoutItem {
  i: string
  x: number
  y: number
  w: number
  h: number
  minW?: number
  minH?: number
  maxW?: number
  maxH?: number
  type: DashboardWidgetType
  config: DashboardWidgetConfig
}

export interface DashboardRecord {
  id: string
  name: string
  isDefault: boolean
  projectId: string | null
  layout: DashboardLayoutItem[]
  createdAt: number
  updatedAt: number
}
