import { AppError } from '../core/errors'
import type { DashboardRepository } from '../repositories/dashboard-repository'
import type { ProjectRepository } from '../repositories/project-repository'
import type { DashboardRecord } from '@shared/types/dashboard'
import type { DashboardCreateInput, DashboardUpdateInput } from '@shared/schemas/dashboard'
import { dashboardLayoutSchema } from '@shared/schemas/dashboard'
import { resolveLayoutCollisions } from '@shared/lib/dashboard-layout'

const DEFAULT_LAYOUT = [
  { i: 'w-devices', x: 0, y: 0, w: 3, h: 3, minW: 2, minH: 2, type: 'stat-devices', config: { title: 'Appareils' } },
  { i: 'w-mqtt', x: 3, y: 0, w: 3, h: 3, minW: 2, minH: 2, type: 'stat-mqtt', config: { title: 'Broker MQTT' } },
  { i: 'w-status', x: 6, y: 0, w: 6, h: 6, minW: 3, minH: 3, type: 'device-status', config: { title: 'Appareils en direct' } }
] as const

export class DashboardService {
  constructor(
    private readonly dashboards: DashboardRepository,
    private readonly projects: ProjectRepository
  ) {}

  ensureDefault(): void {
    if (this.dashboards.count() > 0) return
    const layout = dashboardLayoutSchema.parse(DEFAULT_LAYOUT)
    this.dashboards.create({ name: 'Principal', projectId: null, isDefault: true, layout })
  }

  list(): DashboardRecord[] {
    this.ensureDefault()
    return this.dashboards.list().map((record) => this.repair(record))
  }

  get(id: string): DashboardRecord {
    const dashboard = this.dashboards.get(id)
    if (!dashboard) throw new AppError('NOT_FOUND', 'Tableau de bord introuvable.')
    return this.repair(dashboard)
  }

  create(input: DashboardCreateInput): DashboardRecord {
    if (input.projectId && !this.projects.get(input.projectId)) {
      throw new AppError('NOT_FOUND', 'Le projet sélectionné est introuvable.')
    }
    const isFirst = this.dashboards.count() === 0
    return this.dashboards.create({
      name: input.name,
      projectId: input.projectId,
      isDefault: input.isDefault || isFirst,
      layout: resolveLayoutCollisions(input.layout)
    })
  }

  update(id: string, patch: DashboardUpdateInput): DashboardRecord {
    const existing = this.dashboards.get(id)
    if (!existing) throw new AppError('NOT_FOUND', 'Tableau de bord introuvable.')
    if (patch.projectId !== undefined && patch.projectId !== null && !this.projects.get(patch.projectId)) {
      throw new AppError('NOT_FOUND', 'Le projet sélectionné est introuvable.')
    }
    const nextPatch =
      patch.layout !== undefined
        ? { ...patch, layout: resolveLayoutCollisions(patch.layout) }
        : patch
    const updated = this.dashboards.update(id, nextPatch)
    if (!updated) throw new AppError('NOT_FOUND', 'Tableau de bord introuvable.')
    return updated
  }

  /** Répare les anciennes grilles qui pouvaient contenir des widgets superposés. */
  private repair(record: DashboardRecord): DashboardRecord {
    const layout = resolveLayoutCollisions(record.layout)
    if (
      layout.length === record.layout.length &&
      layout.every((item, index) => {
        const previous = record.layout[index]
        return (
          previous !== undefined &&
          item.x === previous.x &&
          item.y === previous.y &&
          item.w === previous.w &&
          item.h === previous.h
        )
      })
    ) {
      return record
    }
    return this.dashboards.update(record.id, { layout }) ?? record
  }

  delete(id: string): { deleted: boolean } {
    const existing = this.dashboards.get(id)
    if (!existing) throw new AppError('NOT_FOUND', 'Tableau de bord introuvable.')
    const deleted = this.dashboards.delete(id)
    if (deleted && existing.isDefault) {
      const remaining = this.dashboards.list()
      if (remaining.length > 0 && !remaining.some((d) => d.isDefault)) {
        this.dashboards.update(remaining[0].id, { isDefault: true })
      }
    }
    return { deleted }
  }
}
