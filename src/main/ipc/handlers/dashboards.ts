import { IPC_CHANNELS } from '@shared/constants/channels'
import { z } from 'zod'
import { dashboardCreateSchema, dashboardUpdateSchema } from '@shared/schemas/dashboard'
import type { DashboardRecord } from '@shared/types/dashboard'
import { handle } from '../handle'
import type { DashboardService } from '../../services/dashboard-service'

const idSchema = z.object({ id: z.string().min(1) }).strict()
const updateEnvelope = z.object({ id: z.string().min(1), patch: dashboardUpdateSchema }).strict()

export function registerDashboardHandlers(dashboards: DashboardService): void {
  handle<undefined, DashboardRecord[]>(IPC_CHANNELS.DASHBOARDS_LIST, null, () => dashboards.list())

  handle<{ id: string }, DashboardRecord>(IPC_CHANNELS.DASHBOARDS_GET, idSchema, ({ id }) =>
    dashboards.get(id)
  )

  handle(IPC_CHANNELS.DASHBOARDS_CREATE, dashboardCreateSchema, (input) => dashboards.create(input))

  handle<{ id: string; patch: unknown }, DashboardRecord>(
    IPC_CHANNELS.DASHBOARDS_UPDATE,
    updateEnvelope,
    ({ id, patch }) => dashboards.update(id, patch as never)
  )

  handle<{ id: string }, { deleted: boolean }>(
    IPC_CHANNELS.DASHBOARDS_DELETE,
    idSchema,
    ({ id }) => dashboards.delete(id)
  )
}
