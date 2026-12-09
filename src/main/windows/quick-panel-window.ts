import { BrowserWindow, screen, type Rectangle } from 'electron'
import { join } from 'node:path'
import { is } from '@electron-toolkit/utils'
import { trustWebContents, untrustWebContents } from '../ipc/guard'

export class QuickPanelWindow {
  private window: BrowserWindow | null = null

  toggle(anchor: Rectangle): void {
    if (this.window && !this.window.isDestroyed()) {
      if (this.window.isVisible()) this.window.hide()
      else {
        this.position(anchor)
        this.window.show()
        this.window.focus()
      }
      return
    }
    const window = new BrowserWindow({
      width: 360,
      height: 500,
      show: false,
      frame: false,
      resizable: false,
      alwaysOnTop: true,
      skipTaskbar: true,
      backgroundColor: '#14171C',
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
    trustWebContents(window.webContents.id)
    window.once('ready-to-show', () => {
      this.position(anchor)
      window.show()
    })
    window.on('blur', () => window.hide())
    window.on('closed', () => {
      untrustWebContents(window.webContents.id)
      this.window = null
    })
    if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
      const url = new URL(process.env['ELECTRON_RENDERER_URL'])
      url.pathname = '/quick-panel.html'
      void window.loadURL(url.toString())
    } else {
      void window.loadFile(join(__dirname, '../renderer/quick-panel.html'))
    }
  }

  destroy(): void {
    if (this.window && !this.window.isDestroyed()) this.window.destroy()
    this.window = null
  }

  private position(anchor: Rectangle): void {
    const window = this.window
    if (!window || window.isDestroyed()) return
    const display = screen.getDisplayNearestPoint({ x: anchor.x, y: anchor.y })
    const area = display.workArea
    const bounds = window.getBounds()
    const x = Math.max(
      area.x,
      Math.min(anchor.x + anchor.width / 2 - bounds.width / 2, area.x + area.width - bounds.width)
    )
    const belowY = anchor.y + anchor.height + 8
    const y =
      belowY + bounds.height <= area.y + area.height
        ? belowY
        : Math.max(area.y, anchor.y - bounds.height - 8)
    window.setPosition(x, y)
  }
}
