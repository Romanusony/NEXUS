import { BrowserWindow, ipcMain } from 'electron'
import { IPC_CHANNELS } from '@shared/constants/channels'
import { resolvedThemeSchema } from '@shared/schemas/settings'
import { log } from '../../core/logger'
import { isTrustedSender } from '../guard'

export function registerWindowHandlers(): void {
  ipcMain.on(IPC_CHANNELS.WINDOW_SET_THEME, (event, rawTheme: unknown) => {
    if (!isTrustedSender(event)) {
      return
    }

    const parsed = resolvedThemeSchema.safeParse(rawTheme)
    if (!parsed.success) {
      return
    }

    const window = BrowserWindow.fromWebContents(event.sender)
    if (!window) {
      return
    }

    try {
      window.setTitleBarOverlay({
        color: parsed.data === 'dark' ? '#14171C' : '#F4F7FA',
        symbolColor: parsed.data === 'dark' ? '#F4F7FA' : '#0E1116',
        height: 32
      })
    } catch (error) {
      log.warn('Unable to update the title bar overlay', error)
    }
  })
}
