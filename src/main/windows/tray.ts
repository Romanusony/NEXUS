import { app, Menu, nativeImage, Tray } from 'electron'
import { getAssetPath } from '../core/paths'
import type { MainWindowController } from './main-window'

export class TrayController {
  private tray: Tray | null = null

  constructor(private readonly mainWindow: MainWindowController) {}

  create(): void {
    if (this.tray) {
      return
    }

    const iconPath = getAssetPath('branding/app-icon/nexus-notification.ico')
    let icon = nativeImage.createFromPath(iconPath)

    if (icon.isEmpty()) {
      icon = nativeImage.createFromPath(getAssetPath('branding/app-icon/notification-24.png'))
    }

    this.tray = new Tray(icon)
    this.tray.setToolTip('NEXUS — Personal Electronics Control Center')

    const menu = Menu.buildFromTemplate([
      {
        label: 'Ouvrir NEXUS',
        click: () => this.mainWindow.show()
      },
      { type: 'separator' },
      {
        label: 'Quitter NEXUS',
        click: () => {
          this.mainWindow.setQuitting(true)
          app.quit()
        }
      }
    ])

    this.tray.setContextMenu(menu)
    this.tray.on('double-click', () => this.mainWindow.show())
  }

  destroy(): void {
    this.tray?.destroy()
    this.tray = null
  }
}
