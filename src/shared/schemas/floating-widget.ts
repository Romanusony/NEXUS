import { z } from 'zod'

export const floatingWidgetOpenSchema = z
  .object({
    dashboardId: z.string().uuid(),
    widgetId: z.string().trim().min(1).max(100)
  })
  .strict()

export const floatingWidgetIdSchema = z.object({ id: z.string().uuid() }).strict()

export const floatingWidgetUpdateSchema = z
  .object({
    id: z.string().uuid(),
    patch: z
      .object({
        x: z.number().int().min(-10000).max(10000).optional(),
        y: z.number().int().min(-10000).max(10000).optional(),
        width: z.number().int().min(160).max(1200).optional(),
        height: z.number().int().min(120).max(1000).optional(),
        opacity: z.number().min(0.35).max(1).optional(),
        alwaysOnTop: z.boolean().optional(),
        locked: z.boolean().optional()
      })
      .strict()
      .refine((patch) => Object.keys(patch).length > 0)
  })
  .strict()

export type FloatingWidgetOpenInput = z.infer<typeof floatingWidgetOpenSchema>
export type FloatingWidgetUpdateInput = z.infer<typeof floatingWidgetUpdateSchema>
