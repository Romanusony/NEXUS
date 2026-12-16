import type { DashboardWidgetType } from '../schemas/dashboard'

export const DASHBOARD_WIDGET_SIZE_LIMITS = {
  minW: 2,
  minH: 2,
  maxW: 12,
  maxH: 16
} as const

export function dashboardWidgetSizeLimits(type: DashboardWidgetType) {
  const minimum =
    type === 'telemetry-chart'
      ? { minW: 4, minH: 4 }
      : type === 'table' || type === 'device-status'
        ? { minW: 3, minH: 3 }
        : { minW: DASHBOARD_WIDGET_SIZE_LIMITS.minW, minH: DASHBOARD_WIDGET_SIZE_LIMITS.minH }

  return {
    ...minimum,
    maxW: DASHBOARD_WIDGET_SIZE_LIMITS.maxW,
    maxH: DASHBOARD_WIDGET_SIZE_LIMITS.maxH
  }
}

export const FLOATING_WIDGET_SIZE_LIMITS = {
  minWidth: 220,
  minHeight: 160,
  maxWidth: 1200,
  maxHeight: 900,
  chartMinWidth: 360,
  chartMinHeight: 240
} as const
