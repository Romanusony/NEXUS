import { create } from 'zustand'
import type { Settings, SettingsPatch } from '@shared/schemas/settings'
import { errorMessage, unwrap } from '../lib/api'

interface SettingsState {
  settings: Settings | null
  loading: boolean
  error: string | null
  load: () => Promise<void>
  update: (patch: SettingsPatch) => Promise<void>
}

export const useSettingsStore = create<SettingsState>((set, get) => ({
  settings: null,
  loading: true,
  error: null,

  load: async () => {
    set({ loading: true, error: null })
    try {
      const settings = await unwrap(window.nexus.settings.get())
      set({ settings, loading: false })
    } catch (error) {
      set({ loading: false, error: errorMessage(error) })
    }
  },

  update: async (patch) => {
    const previous = get().settings
    if (!previous) {
      return
    }

    const optimistic = { ...previous, ...patch }
    set({ settings: optimistic, error: null })

    try {
      const settings = await unwrap(window.nexus.settings.update(patch))
      set({ settings })
    } catch (error) {
      set({ settings: previous, error: errorMessage(error) })
      throw error
    }
  }
}))
