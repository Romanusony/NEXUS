import { create } from 'zustand'
import type { DashboardRecord, DashboardLayoutItem } from '@shared/types/dashboard'
import type { DashboardCreateInput, DashboardUpdateInput } from '@shared/schemas/dashboard'
import { errorMessage, unwrap } from '../lib/api'

interface DashboardState {
  dashboards: DashboardRecord[]
  selectedId: string | null
  loading: boolean
  ready: boolean
  error: string | null
  load: (force?: boolean) => Promise<void>
  select: (id: string) => void
  create: (input: DashboardCreateInput) => Promise<DashboardRecord>
  update: (id: string, patch: DashboardUpdateInput) => Promise<DashboardRecord>
  remove: (id: string) => Promise<void>
  setLayoutLocal: (id: string, layout: DashboardLayoutItem[]) => void
}

function sortDashboards(items: DashboardRecord[]): DashboardRecord[] {
  return [...items].sort((a, b) => (Number(b.isDefault) - Number(a.isDefault)) || (b.updatedAt - a.updatedAt))
}

export const useDashboardStore = create<DashboardState>((set, get) => ({
  dashboards: [],
  selectedId: null,
  loading: true,
  ready: false,
  error: null,

  load: async (force = false) => {
    if (get().ready && !force) return
    set({ loading: true, error: null })
    try {
      const dashboards = await unwrap(window.nexus.dashboards.list())
      const sorted = sortDashboards(dashboards)
      const current = get().selectedId
      const selectedId = current && sorted.some((d) => d.id === current)
        ? current
        : (sorted.find((d) => d.isDefault)?.id ?? sorted[0]?.id ?? null)
      set({ dashboards: sorted, selectedId, loading: false, ready: true })
    } catch (error) {
      set({ loading: false, error: errorMessage(error) })
    }
  },

  select: (id) => set({ selectedId: id }),

  create: async (input) => {
    set({ error: null })
    try {
      const dashboard = await unwrap(window.nexus.dashboards.create(input))
      set((state) => ({
        dashboards: sortDashboards([dashboard, ...state.dashboards.map((d) => dashboard.isDefault ? { ...d, isDefault: false } : d)]),
        selectedId: dashboard.id
      }))
      return dashboard
    } catch (error) {
      set({ error: errorMessage(error) }); throw error
    }
  },

  update: async (id, patch) => {
    set({ error: null })
    try {
      const dashboard = await unwrap(window.nexus.dashboards.update(id, patch))
      set((state) => ({
        dashboards: sortDashboards(state.dashboards.map((d) => d.id === id ? dashboard : (dashboard.isDefault ? { ...d, isDefault: false } : d)))
      }))
      return dashboard
    } catch (error) {
      set({ error: errorMessage(error) }); throw error
    }
  },

  remove: async (id) => {
    set({ error: null })
    try {
      await unwrap(window.nexus.dashboards.remove(id))
      const remaining = get().dashboards.filter((d) => d.id !== id)
      const selectedId = get().selectedId === id
        ? (remaining.find((d) => d.isDefault)?.id ?? remaining[0]?.id ?? null)
        : get().selectedId
      set({ dashboards: sortDashboards(remaining), selectedId })
      // reload to pick up new default assignment from server
      await get().load(true)
    } catch (error) {
      set({ error: errorMessage(error) }); throw error
    }
  },

  setLayoutLocal: (id, layout) => {
    set((state) => ({
      dashboards: state.dashboards.map((d) => d.id === id ? { ...d, layout } : d)
    }))
  }
}))
