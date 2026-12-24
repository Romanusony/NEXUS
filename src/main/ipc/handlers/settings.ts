import { app } from 'electron'
import { IPC_CHANNELS } from '@shared/constants/channels'
import { settingsPatchSchema, type Settings, type SettingsPatch } from '@shared/schemas/settings'
import { handle } from '../handle'
import type { SettingsService } from '../../services/settings-service'
import type { NtfyService } from '../../services/ntfy-service'

import type { ReminderService } from '../../services/reminder-service'

export function registerSettingsHandlers(
  settings: SettingsService,
  ntfy: NtfyService,
  reminders: ReminderService
): void {
  handle<undefined, Settings>(IPC_CHANNELS.SETTINGS_GET, null, () => settings.get())

  handle<SettingsPatch, Settings>(IPC_CHANNELS.SETTINGS_UPDATE, settingsPatchSchema, (patch) => {
    const next = settings.update(patch)
    if (Object.keys(patch).some((key) => key.startsWith('scheduledNotification'))) {
      reminders.syncLegacySchedule()
      void reminders.tick()
    }

    if (app.isPackaged && !process.env.NEXUS_E2E_USER_DATA && patch.startAtLogin !== undefined) {
      app.setLoginItemSettings({ name: 'NEXUS Preview', openAtLogin: next.startAtLogin })
    }

    return next
  })

  handle<undefined, { ok: boolean }>(IPC_CHANNELS.SETTINGS_TEST_NTFY, null, () => ntfy.sendTest())
}
