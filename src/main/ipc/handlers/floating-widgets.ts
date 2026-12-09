import { IPC_CHANNELS } from '@shared/constants/channels'
import {
  floatingWidgetIdSchema,
  floatingWidgetOpenSchema,
  floatingWidgetUpdateSchema
} from '@shared/schemas/floating-widget'
import type { FloatingWidgetRecord } from '@shared/types/floating-widget'
import { handle } from '../handle'
import type { FloatingWidgetService } from '../../services/floating-widget-service'
import type { FloatingWidgetWindows } from '../../windows/floating-widget-windows'
import type { MainWindowController } from '../../windows/main-window'

export function registerFloatingWidgetHandlers(
  service: FloatingWidgetService,
  windows: FloatingWidgetWindows,
  mainWindow: MainWindowController
): void {
  handle<undefined, FloatingWidgetRecord[]>(IPC_CHANNELS.FLOATING_WIDGETS_LIST, null, () =>
    service.list()
  )
  handle<{ id: string }, FloatingWidgetRecord>(
    IPC_CHANNELS.FLOATING_WIDGETS_GET,
    floatingWidgetIdSchema,
    ({ id }) => service.get(id)
  )
  handle<{ dashboardId: string; widgetId: string }, FloatingWidgetRecord>(
    IPC_CHANNELS.FLOATING_WIDGETS_OPEN,
    floatingWidgetOpenSchema,
    (input) => {
      const widget = service.open(input.dashboardId, input.widgetId)
      windows.open(widget.id)
      return widget
    }
  )
  handle<{ id: string; patch: Record<string, unknown> }, FloatingWidgetRecord>(
    IPC_CHANNELS.FLOATING_WIDGETS_UPDATE,
    floatingWidgetUpdateSchema,
    (input) => {
      const widget = service.update(input)
      windows.apply(widget.id, input.patch)
      return widget
    }
  )
  handle<{ id: string }, { deleted: boolean }>(
    IPC_CHANNELS.FLOATING_WIDGETS_CLOSE,
    floatingWidgetIdSchema,
    ({ id }) => {
      windows.close(id)
      return service.close(id)
    }
  )
  handle<{ id: string }, { opened: boolean }>(
    IPC_CHANNELS.FLOATING_WIDGETS_EDIT,
    floatingWidgetIdSchema,
    ({ id }) => {
      const widget = service.get(id)
      mainWindow.show()
      mainWindow.send(IPC_CHANNELS.DASHBOARD_WIDGET_ACTIVATE, {
        dashboardId: widget.dashboardId,
        widgetId: widget.widgetId,
        mode: 'edit'
      })
      return { opened: true }
    }
  )
}
