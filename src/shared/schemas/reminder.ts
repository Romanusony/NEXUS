import { z } from 'zod'

export const reminderRecurrenceSchema = z.enum(['none', 'daily', 'weekly'])
export type ReminderRecurrence = z.infer<typeof reminderRecurrenceSchema>

export const reminderInputSchema = z.object({
  title: z.string().trim().min(1, 'Titre requis.').max(120),
  message: z.string().trim().min(1, 'Message requis.').max(240),
  dueAt: z.number().int().positive('Date invalide.'),
  recurrence: reminderRecurrenceSchema,
  daysOfWeek: z.array(z.number().int().min(0).max(6)).max(7),
  enabled: z.boolean()
}).strict()

export const reminderPatchSchema = reminderInputSchema.partial().strict()

export type ReminderInput = z.infer<typeof reminderInputSchema>
export type ReminderPatch = z.infer<typeof reminderPatchSchema>

export interface ReminderRecord {
  id: string
  title: string
  message: string
  dueAt: number
  recurrence: ReminderRecurrence
  daysOfWeek: number[]
  enabled: boolean
  lastFiredAt: number | null
  nextDueAt: number | null
  createdAt: number
  updatedAt: number
  delivery?: Partial<Record<'ntfy' | 'native', string>>
  legacySchedule: boolean
}

export interface ReminderDeliveryRecord {
  id: string
  reminderId: string
  occurrenceAt: number
  channel: string
  status: string
  error: string | null
  createdAt: number
}
