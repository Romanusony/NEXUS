import { z } from 'zod'
import { ALERT_OPERATORS } from '../types/alert'

const metricKeySchema = z.string().trim().regex(/^[a-z][a-z0-9_]{0,39}$/)

export const alertOperatorSchema = z.enum(ALERT_OPERATORS)

export const alertRuleInputSchema = z
  .object({
    deviceId: z.string().uuid(),
    metricKey: metricKeySchema,
    operator: alertOperatorSchema,
    threshold: z.number().finite(),
    enabled: z.boolean().default(true)
  })
  .strict()

export const alertRuleUpdateSchema = z
  .object({
    metricKey: metricKeySchema.optional(),
    operator: alertOperatorSchema.optional(),
    threshold: z.number().finite().optional(),
    enabled: z.boolean().optional()
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, { message: 'Aucune modification.' })

export const alertRuleIdSchema = z.object({ id: z.string().uuid() }).strict()

export const alertRulesQuerySchema = z
  .object({ deviceId: z.string().uuid().optional() })
  .strict()

export const alertEventsQuerySchema = z
  .object({
    deviceId: z.string().uuid().optional(),
    limit: z.number().int().min(1).max(200).default(50),
    activeOnly: z.boolean().default(false)
  })
  .strict()

export type AlertRuleCreateInput = z.infer<typeof alertRuleInputSchema>
export type AlertRuleUpdateInput = z.infer<typeof alertRuleUpdateSchema>
export type AlertRulesQuery = z.infer<typeof alertRulesQuerySchema>
export type AlertEventsQueryInput = z.input<typeof alertEventsQuerySchema>
