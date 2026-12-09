import { z } from 'zod'
import { ALERT_OPERATORS } from '../types/alert'

const metricKeySchema = z
  .string()
  .trim()
  .regex(/^[a-z][a-z0-9_]{0,39}$/)

export const alertOperatorSchema = z.enum(ALERT_OPERATORS)
const alertActionSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('notify') }).strict(),
  z
    .object({
      kind: z.literal('command'),
      command: z
        .string()
        .trim()
        .regex(/^[a-z][a-z0-9_-]{0,39}$/),
      args: z
        .record(
          z.string().trim().min(1).max(40),
          z.union([z.string().max(120), z.number().finite(), z.boolean()])
        )
        .default({})
    })
    .strict(),
  z
    .object({
      kind: z.literal('widget'),
      dashboardId: z.string().uuid(),
      widgetId: z.string().trim().min(1).max(100)
    })
    .strict()
])

export const alertRuleInputSchema = z
  .object({
    deviceId: z.string().uuid(),
    metricKey: metricKeySchema,
    operator: alertOperatorSchema,
    threshold: z.number().finite(),
    hysteresis: z.number().finite().min(0).default(0),
    cooldownSeconds: z.number().int().min(0).max(604800).default(0),
    action: alertActionSchema.default({ kind: 'notify' }),
    enabled: z.boolean().default(true)
  })
  .strict()

export const alertRuleUpdateSchema = z
  .object({
    metricKey: metricKeySchema.optional(),
    operator: alertOperatorSchema.optional(),
    threshold: z.number().finite().optional(),
    hysteresis: z.number().finite().min(0).optional(),
    cooldownSeconds: z.number().int().min(0).max(604800).optional(),
    action: alertActionSchema.optional(),
    enabled: z.boolean().optional()
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, { message: 'Aucune modification.' })

export const alertRuleIdSchema = z.object({ id: z.string().uuid() }).strict()

export const alertRulesQuerySchema = z.object({ deviceId: z.string().uuid().optional() }).strict()

export const alertEventsQuerySchema = z
  .object({
    deviceId: z.string().uuid().optional(),
    limit: z.number().int().min(1).max(200).default(50),
    activeOnly: z.boolean().default(false)
  })
  .strict()

export type AlertRuleCreateInput = z.input<typeof alertRuleInputSchema>
export type AlertRuleUpdateInput = z.infer<typeof alertRuleUpdateSchema>
export type AlertRulesQuery = z.infer<typeof alertRulesQuerySchema>
export type AlertEventsQueryInput = z.input<typeof alertEventsQuerySchema>
