import type { SettingsService } from '../services/settings-service'
import { registerAppHandlers } from './handlers/app'
import { registerSettingsHandlers } from './handlers/settings'
import { registerWindowHandlers } from './handlers/window'

export function registerIpcHandlers(settings: SettingsService): void {
  registerAppHandlers()
  registerSettingsHandlers(settings)
  registerWindowHandlers()
}
