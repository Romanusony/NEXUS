import {
  DEFAULT_SETTINGS,
  settingsPatchSchema,
  settingsSchema,
  type Settings,
  type SettingsPatch
} from '@shared/schemas/settings'
import type { NexusDatabase } from '../db/database'
import { log } from '../core/logger'

const SETTINGS_KEY = 'app.settings'

export class SettingsService {
  private cache: Settings

  constructor(private readonly db: NexusDatabase) {
    this.cache = this.load()
  }

  private load(): Settings {
    const raw = this.db.getSetting(SETTINGS_KEY)
    if (!raw) {
      return { ...DEFAULT_SETTINGS }
    }

    try {
      const saved = JSON.parse(raw) as Partial<Settings>
      const legacyStrips = saved.wledHost
        ? [{
            id: 'legacy-wled',
            name: 'Bandeau LED 1',
            host: saved.wledHost,
            groupId: null,
            favorites: saved.wledFavorites ?? []
          }]
        : []
      const parsed = settingsSchema.safeParse({
        ...DEFAULT_SETTINGS,
        ...saved,
        wledStrips: saved.wledStrips ?? legacyStrips,
        wledGroups: saved.wledGroups ?? []
      })
      if (parsed.success) {
        return parsed.data
      }
      log.warn('Invalid settings in database, using defaults')
    } catch (error) {
      log.warn('Unable to parse settings, using defaults', error)
    }

    return { ...DEFAULT_SETTINGS }
  }

  reload(): void {
    this.cache = this.load()
  }

  get(): Settings {
    return this.cache
  }

  update(patch: SettingsPatch): Settings {
    const validPatch = settingsPatchSchema.parse(patch)
    const next = settingsSchema.parse({ ...this.cache, ...validPatch })
    this.db.setSetting(SETTINGS_KEY, JSON.stringify(next))
    this.cache = next
    return next
  }
}
