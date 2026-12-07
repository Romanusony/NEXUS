export type DashboardWidgetType = 'metric' | 'device-status' | 'telemetry-chart' | 'stat-devices' | 'stat-mqtt'

export interface DashboardWidgetConfig {
  deviceId?: string
  metricKey?: string
  title?: string
}

export interface DashboardLayoutItem {
  i: string
  x: number
  y: number
  w: number
  h: number
  minW?: number
  minH?: number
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
