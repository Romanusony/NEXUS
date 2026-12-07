import { z } from 'zod'

export const dashboardWidgetTypeSchema = z.enum(['metric', 'device-status', 'telemetry-chart', 'stat-devices', 'stat-mqtt'])

export const dashboardWidgetConfigSchema = z.object({
  deviceId: z.string().min(1).optional(),
  metricKey: z.string().min(1).max(60).optional(),
  title: z.string().trim().max(80).optional()
}).strict()

export const dashboardLayoutItemSchema = z.object({
  i: z.string().min(1).max(80),
  x: z.number().int().min(0).max(100),
  y: z.number().int().min(0).max(1000),
  w: z.number().int().min(1).max(12),
  h: z.number().int().min(1).max(40),
  minW: z.number().int().min(1).max(12).optional(),
  minH: z.number().int().min(1).max(40).optional(),
  type: dashboardWidgetTypeSchema,
  config: dashboardWidgetConfigSchema.default({})
}).strict()

export const dashboardLayoutSchema = z.array(dashboardLayoutItemSchema).max(100)

export const dashboardCreateSchema = z.object({
  name: z.string().trim().min(1).max(80),
  projectId: z.string().trim().min(1).nullable().default(null),
  isDefault: z.boolean().default(false),
  layout: dashboardLayoutSchema.default([])
}).strict()

export const dashboardUpdateSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  projectId: z.string().trim().min(1).nullable().optional(),
  isDefault: z.boolean().optional(),
  layout: dashboardLayoutSchema.optional()
}).strict().refine((v) => Object.keys(v).length > 0, { message: 'Aucune modification.' })

export type DashboardCreateInput = z.infer<typeof dashboardCreateSchema>
export type DashboardUpdateInput = z.infer<typeof dashboardUpdateSchema>
export type DashboardLayoutItemInput = z.infer<typeof dashboardLayoutItemSchema>
