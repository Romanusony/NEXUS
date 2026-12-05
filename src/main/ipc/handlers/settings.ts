import { app } from 'electron'
import { IPC_CHANNELS } from '@shared/constants/channels'
import { settingsPatchSchema, type Settings, type SettingsPatch } from '@shared/schemas/settings'
import { handle } from '../handle'
import type { SettingsService } from '../../services/settings-service'

export function registerSettingsHandlers(settings: SettingsService): void {
  handle<undefined, Settings>(IPC_CHANNELS.SETTINGS_GET, null, () => settings.get())

  handle<SettingsPatch, Settings>(IPC_CHANNELS.SETTINGS_UPDATE, settingsPatchSchema, (patch) => {
    const next = settings.update(patch)

    if (app.isPackaged && patch.startAtLogin !== undefined) {
      app.setLoginItemSettings({ openAtLogin: next.startAtLogin })
    }

    return next
  })
}
