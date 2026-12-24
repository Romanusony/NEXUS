import { BrowserWindow, shell } from 'electron'
import { join } from 'node:path'
import { is } from '@electron-toolkit/utils'
import { getAssetPath } from '../core/paths'
import { trustWebContents, untrustWebContents } from '../ipc/guard'
import type { SettingsService } from '../services/settings-service'

export class MainWindowController {
  private window: BrowserWindow | null = null
  private quitting = false
  private rendererReady = false
  private readonly pendingMessages: Array<{ channel: string; payload: unknown }> = []

  constructor(private readonly settingsService: SettingsService) {}

  create(): BrowserWindow {
    if (this.window && !this.window.isDestroyed()) {
      return this.window
    }

    const window = new BrowserWindow({
      width: 1280,
      height: 820,
      minWidth: 980,
      minHeight: 640,
      show: false,
      title: 'NEXUS Preview',
      backgroundColor: '#14171C',
      icon: getAssetPath('branding/app-icon/icone-256.png'),
      titleBarStyle: 'hidden',
      titleBarOverlay: {
        color: '#14171C',
        symbolColor: '#F4F7FA',
        height: 32
      },
      autoHideMenuBar: true,
      webPreferences: {
        preload: join(__dirname, '../preload/index.js'),
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        nodeIntegrationInWorker: false,
        webSecurity: true,
        allowRunningInsecureContent: false,
        spellcheck: false,
        devTools: is.dev
      }
    })

    this.window = window
    this.rendererReady = false
    const webContentsId = window.webContents.id
    trustWebContents(webContentsId)

    window.on('closed', () => {
      untrustWebContents(webContentsId)
      this.window = null
      this.rendererReady = false
    })

    window.on('close', (event) => {
      if (!this.quitting && this.settingsService.get().closeToTray) {
        event.preventDefault()
        window.hide()
      }
    })

    window.once('ready-to-show', () => {
      if (process.env['NEXUS_E2E_HIDDEN'] !== '1') window.show()
    })

    window.webContents.setWindowOpenHandler(({ url }) => {
      if (url.startsWith('https://')) {
        void shell.openExternal(url)
      }
      return { action: 'deny' }
    })

    window.webContents.on('will-navigate', (event, url) => {
      const devUrl = process.env['ELECTRON_RENDERER_URL']
      const allowed = devUrl ? url.startsWith(devUrl) : url.startsWith('file://')

      if (!allowed) {
        event.preventDefault()
      }
    })

    window.webContents.on('will-attach-webview', (event) => {
      event.preventDefault()
    })

    if (is.dev && process.env['NEXUS_DEVTOOLS'] === '1') {
      window.webContents.openDevTools({ mode: 'detach' })
    }

    if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
      void window.loadURL(process.env['ELECTRON_RENDERER_URL'])
    } else {
      void window.loadFile(join(__dirname, '../renderer/index.html'))
    }

    return window
  }

  show(): void {
    const window = this.window && !this.window.isDestroyed() ? this.window : this.create()

    if (window.isMinimized()) {
      window.restore()
    }

    window.show()
    window.focus()
  }

  getWindow(): BrowserWindow | null {
    return this.window
  }

  send(channel: string, payload: unknown): void {
    if (this.window && !this.window.isDestroyed()) {
      if (!this.rendererReady) {
        this.pendingMessages.push({ channel, payload })
        return
      }
      this.window.webContents.send(channel, payload)
    }
  }

  markRendererReady(): void {
    this.rendererReady = true
    if (!this.window || this.window.isDestroyed()) return
    for (const { channel, payload } of this.pendingMessages.splice(0)) {
      this.window.webContents.send(channel, payload)
    }
  }

  setQuitting(value: boolean): void {
    this.quitting = value
  }

  destroy(): void {
    this.quitting = true
    if (this.window && !this.window.isDestroyed()) {
      this.window.destroy()
    }
    this.window = null
  }
}
