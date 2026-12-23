import { IPC_CHANNELS } from '@shared/constants/channels'
import {
  reminderInputSchema,
  reminderPatchSchema,
  type ReminderInput,
  type ReminderRecord
} from '@shared/schemas/reminder'
import { z } from 'zod'
import { handle } from '../handle'
import type { ReminderService } from '../../services/reminder-service'

export function registerReminderHandlers(reminders: ReminderService): void {
  handle<undefined, ReminderRecord[]>(IPC_CHANNELS.REMINDERS_LIST, null, () => reminders.list())
  handle<ReminderInput, ReminderRecord>(IPC_CHANNELS.REMINDERS_CREATE, reminderInputSchema, (input) =>
    reminders.create(input)
  )
  const updateSchema = z.object({ id: z.string().min(1), patch: reminderPatchSchema }).strict()
  handle<z.infer<typeof updateSchema>, ReminderRecord>(
    IPC_CHANNELS.REMINDERS_UPDATE,
    updateSchema,
    ({ id, patch }) => reminders.update(id, patch)
  )
  handle<{ id: string }, { deleted: boolean }>(
    IPC_CHANNELS.REMINDERS_DELETE,
    z.object({ id: z.string().min(1) }).strict(),
    ({ id }) => ({ deleted: reminders.delete(id) })
  )
  handle<undefined, { ntfy: string; native: string }>(IPC_CHANNELS.REMINDERS_TEST, null, () =>
    reminders.sendTest()
  )
}
