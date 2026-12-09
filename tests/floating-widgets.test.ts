import { describe, expect, it } from 'vitest'
import { NexusDatabase } from '../src/main/db/database'
import { DashboardRepository } from '../src/main/repositories/dashboard-repository'
import { FloatingWidgetRepository } from '../src/main/repositories/floating-widget-repository'
import {
  FloatingWidgetService,
  MAX_FLOATING_WIDGETS
} from '../src/main/services/floating-widget-service'

describe('widgets flottants persistés', () => {
  it('restaure leur configuration et leur géométrie après rechargement du dépôt', () => {
    const db = new NexusDatabase(':memory:')
    const dashboard = new DashboardRepository(db).create({
      name: 'Principal',
      projectId: null,
      isDefault: true,
      layout: [
        {
          i: 'temperature',
          x: 0,
          y: 0,
          w: 3,
          h: 3,
          type: 'metric',
          config: { title: 'Température', metricKey: 'temperature' }
        }
      ]
    })
    const widgets = new FloatingWidgetRepository(db)
    const widget = widgets.create(dashboard.id, dashboard.layout[0])
    widgets.update(widget.id, {
      x: 550,
      y: 280,
      width: 360,
      height: 240,
      opacity: 0.8,
      alwaysOnTop: true,
      locked: true
    })

    const reopened = new FloatingWidgetRepository(db).get(widget.id)
    expect(reopened).toMatchObject({
      dashboardId: dashboard.id,
      widgetId: 'temperature',
      item: { config: { title: 'Température' } },
      x: 550,
      y: 280,
      width: 360,
      height: 240,
      opacity: 0.8,
      alwaysOnTop: true,
      locked: true
    })
    db.close()
  })

  it('limite le nombre de widgets flottants simultanés', () => {
    let count = 0
    const item = {
      i: 'widget',
      x: 0,
      y: 0,
      w: 2,
      h: 2,
      type: 'metric' as const,
      config: {}
    }
    const repository = {
      find: () => null,
      list: () => Array.from({ length: count }),
      create: () => {
        count += 1
        return {} as ReturnType<FloatingWidgetRepository['create']>
      }
    } as unknown as FloatingWidgetRepository
    const dashboards = {
      get: () => ({ layout: [item, { ...item, i: 'another-widget' }] })
    } as unknown as ConstructorParameters<typeof FloatingWidgetService>[1]
    const service = new FloatingWidgetService(repository, dashboards)

    for (let index = 0; index < MAX_FLOATING_WIDGETS; index += 1) {
      service.open('dashboard', 'widget')
    }

    expect(count).toBe(MAX_FLOATING_WIDGETS)
    expect(() => service.open('dashboard', 'another-widget')).toThrow(
      `Limite de ${MAX_FLOATING_WIDGETS} widgets flottants atteinte.`
    )
  })


  it('ignore et nettoie un widget flottant orphelin apres suppression du widget du tableau', () => {
    const db = new NexusDatabase(':memory:')
    const dashboard = new DashboardRepository(db).create({
      name: 'Principal',
      projectId: null,
      isDefault: true,
      layout: [
        { i: 'keep', x: 0, y: 0, w: 2, h: 2, type: 'metric', config: { title: 'A garder' } },
        { i: 'drop', x: 2, y: 0, w: 2, h: 2, type: 'metric', config: { title: 'A supprimer' } }
      ]
    })
    const widgets = new FloatingWidgetRepository(db)
    const keep = widgets.create(dashboard.id, dashboard.layout[0])
    const drop = widgets.create(dashboard.id, dashboard.layout[1])

    db.run(
      'UPDATE dashboards SET layout_json = ? WHERE id = ?',
      JSON.stringify([dashboard.layout[0]]),
      dashboard.id
    )

    const list = widgets.list()
    expect(list.map((w) => w.id)).toEqual([keep.id])
    expect(widgets.get(drop.id)).toBeNull()
    expect(widgets.get(keep.id)?.widgetId).toBe('keep')
    db.close()
  })
})
