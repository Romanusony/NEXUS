import { AppError } from '../core/errors'
import type { DashboardService } from './dashboard-service'
import type { FloatingWidgetRepository } from '../repositories/floating-widget-repository'
import type { FloatingWidgetRecord } from '@shared/types/floating-widget'
import type { FloatingWidgetUpdateInput } from '@shared/schemas/floating-widget'

export const MAX_FLOATING_WIDGETS = 12

export class FloatingWidgetService {
  constructor(
    private readonly widgets: FloatingWidgetRepository,
    private readonly dashboards: DashboardService
  ) {}

  list(): FloatingWidgetRecord[] {
    return this.widgets.list()
  }

  get(id: string): FloatingWidgetRecord {
    const widget = this.widgets.get(id)
    if (!widget) throw new AppError('NOT_FOUND', 'Widget flottant introuvable.')
    return widget
  }

  open(dashboardId: string, widgetId: string): FloatingWidgetRecord {
    const dashboard = this.dashboards.get(dashboardId)
    const item = dashboard.layout.find((entry) => entry.i === widgetId)
    if (!item) throw new AppError('NOT_FOUND', 'Widget de tableau de bord introuvable.')
    const existing = this.widgets.find(dashboardId, widgetId)
    if (existing) return existing
    if (this.widgets.list().length >= MAX_FLOATING_WIDGETS) {
      throw new AppError(
        'VALIDATION_ERROR',
        `Limite de ${MAX_FLOATING_WIDGETS} widgets flottants atteinte.`
      )
    }
    return this.widgets.create(dashboardId, item)
  }

  update(input: FloatingWidgetUpdateInput): FloatingWidgetRecord {
    const updated = this.widgets.update(input.id, input.patch)
    if (!updated) throw new AppError('NOT_FOUND', 'Widget flottant introuvable.')
    return updated
  }

  close(id: string): { deleted: boolean } {
    if (!this.widgets.get(id)) throw new AppError('NOT_FOUND', 'Widget flottant introuvable.')
    return { deleted: this.widgets.remove(id) }
  }

  pruneMissing(dashboardId: string, validWidgetIds: string[]): string[] {
    return this.widgets.pruneMissing(dashboardId, validWidgetIds)
  }

  closeByDashboard(dashboardId: string): string[] {
    return this.widgets.removeByDashboard(dashboardId)
  }
}
