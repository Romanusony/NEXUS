import { app, Menu, session } from 'electron'
import { NexusDatabase } from '../db/database'
import { SettingsService } from '../services/settings-service'
import { MainWindowController } from '../windows/main-window'
import { TrayController } from '../windows/tray'
import { registerIpcHandlers } from '../ipc'
import { log } from '../core/logger'

export class NexusApplication {
  private database: NexusDatabase | null = null
  private settings: SettingsService | null = null
  private mainWindow: MainWindowController | null = null
  private tray: TrayController | null = null
  private started = false

  async start(): Promise<void> {
    if (this.started) {
      return
    }
    this.started = true

    await app.whenReady()

    app.setAppUserModelId('com.nexus.controlcenter')
    Menu.setApplicationMenu(null)

    session.defaultSession.setPermissionRequestHandler((_webContents, _permission, callback) =>
      callback(false)
    )

    app.on('web-contents-created', (_event, contents) => {
      contents.setWindowOpenHandler(() => ({ action: 'deny' }))
      contents.on('will-attach-webview', (event) => event.preventDefault())
    })

    this.database = new NexusDatabase()
    this.settings = new SettingsService(this.database)

    this.mainWindow = new MainWindowController(this.settings)
    registerIpcHandlers(this.settings)
    this.mainWindow.create()

    this.tray = new TrayController(this.mainWindow)
    this.tray.create()

    log.info('NEXUS started', {
      version: app.getVersion(),
      packaged: app.isPackaged
    })
  }

  showMainWindow(): void {
    this.mainWindow?.show()
  }

  shutdown(): void {
    if (!this.started) {
      return
    }

    this.mainWindow?.setQuitting(true)
    this.mainWindow?.destroy()
    this.mainWindow = null

    this.tray?.destroy()
    this.tray = null

    this.database?.close()
    this.database = null
    this.settings = null
    this.started = false

    log.info('NEXUS stopped')
  }
}
