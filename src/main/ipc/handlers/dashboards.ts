import { IPC_CHANNELS } from '@shared/constants/channels'
import { z } from 'zod'
import { dashboardCreateSchema, dashboardUpdateSchema } from '@shared/schemas/dashboard'
import type { DashboardRecord } from '@shared/types/dashboard'
import { handle } from '../handle'
import type { DashboardService } from '../../services/dashboard-service'
import type { FloatingWidgetService } from '../../services/floating-widget-service'
import type { FloatingWidgetWindows } from '../../windows/floating-widget-windows'

const idSchema = z.object({ id: z.string().min(1) }).strict()
const updateEnvelope = z.object({ id: z.string().min(1), patch: dashboardUpdateSchema }).strict()

export function registerDashboardHandlers(
  dashboards: DashboardService,
  floatingWidgets: FloatingWidgetService,
  floatingWindows: FloatingWidgetWindows | null
): void {
  handle<undefined, DashboardRecord[]>(IPC_CHANNELS.DASHBOARDS_LIST, null, () => dashboards.list())

  handle<{ id: string }, DashboardRecord>(IPC_CHANNELS.DASHBOARDS_GET, idSchema, ({ id }) =>
    dashboards.get(id)
  )

  handle(IPC_CHANNELS.DASHBOARDS_CREATE, dashboardCreateSchema, (input) => dashboards.create(input))

  handle<{ id: string; patch: unknown }, DashboardRecord>(
    IPC_CHANNELS.DASHBOARDS_UPDATE,
    updateEnvelope,
    ({ id, patch }) => {
      const updated = dashboards.update(id, patch as never)
      for (const widget of floatingWidgets.list()) {
        if (widget.dashboardId !== id) continue
        const item = updated.layout.find((entry) => entry.i === widget.widgetId)
        if (!item) {
          floatingWindows?.close(widget.id)
          try {
            floatingWidgets.close(widget.id)
          } catch {
            // already removed
          }
        }
      }
      return updated
    }
  )

  handle<{ id: string }, { deleted: boolean }>(
    IPC_CHANNELS.DASHBOARDS_DELETE,
    idSchema,
    ({ id }) => {
      for (const widget of floatingWidgets.list()) {
        if (widget.dashboardId !== id) continue
        floatingWindows?.close(widget.id)
        try { floatingWidgets.close(widget.id) } catch { /* already removed */ }
      }
      return dashboards.delete(id)
    }
  )
}
