import { BrowserWindow, screen } from 'electron'
import { join } from 'node:path'
import { is } from '@electron-toolkit/utils'
import { trustWebContents, untrustWebContents } from '../ipc/guard'
import type { FloatingWidgetService } from '../services/floating-widget-service'
import { FLOATING_WIDGET_SIZE_LIMITS } from '@shared/constants/widget-sizing'

export class FloatingWidgetWindows {
  private readonly windows = new Map<string, BrowserWindow>()
  private readonly saveTimers = new Map<string, ReturnType<typeof setTimeout>>()

  constructor(private readonly widgets: FloatingWidgetService) {}

  open(id: string): void {
    const widget = this.widgets.get(id)
    const minWidth = widget.item.type === 'telemetry-chart'
      ? FLOATING_WIDGET_SIZE_LIMITS.chartMinWidth
      : FLOATING_WIDGET_SIZE_LIMITS.minWidth
    const minHeight = widget.item.type === 'telemetry-chart'
      ? FLOATING_WIDGET_SIZE_LIMITS.chartMinHeight
      : FLOATING_WIDGET_SIZE_LIMITS.minHeight
    const existing = this.windows.get(id)
    if (existing && !existing.isDestroyed()) {
      existing.show()
      existing.focus()
      return
    }
    const area = screen.getDisplayMatching({
      x: widget.x,
      y: widget.y,
      width: widget.width,
      height: widget.height
    }).workArea
    const width = Math.min(Math.max(widget.width, minWidth), FLOATING_WIDGET_SIZE_LIMITS.maxWidth, area.width)
    const height = Math.min(Math.max(widget.height, minHeight), FLOATING_WIDGET_SIZE_LIMITS.maxHeight, area.height)
    let x = Math.max(area.x, Math.min(widget.x, area.x + area.width - width))
    let y = Math.max(area.y, Math.min(widget.y, area.y + area.height - height))
    const occupied = [...this.windows.values()].filter(w => !w.isDestroyed()).map(w => w.getBounds())
    const free = (left: number, top: number) => !occupied.some(b =>
      left < b.x+b.width && left+width > b.x && top < b.y+b.height && top+height > b.y)
    if (!free(x,y)) {
      const xs = [area.x, ...occupied.map(b => b.x+b.width+4)].sort((a,b)=>a-b)
      const ys = [area.y, ...occupied.map(b => b.y+b.height+4)].sort((a,b)=>a-b)
      const slot = ys.flatMap(top => xs.map(left => ({left,top}))).find(({left,top}) =>
        left >= area.x && top >= area.y && left+width <= area.x+area.width &&
        top+height <= area.y+area.height && free(left,top))
      // Si l'écran est plein, laisser au moins les poignées de déplacement accessibles.
      x = slot?.left ?? area.x + Math.min(area.width-width, 28*occupied.length)
      y = slot?.top ?? area.y + Math.min(area.height-height, 28*occupied.length)
    }
    if (x !== widget.x || y !== widget.y) this.widgets.update({id,patch:{x,y}})
    const window = new BrowserWindow({
      x,
      y,
      width,
      height,
      minWidth,
      minHeight,
      maxWidth: FLOATING_WIDGET_SIZE_LIMITS.maxWidth,
      maxHeight: FLOATING_WIDGET_SIZE_LIMITS.maxHeight,
      show: false,
      frame: false,
      resizable: !widget.locked,
      alwaysOnTop: widget.alwaysOnTop,
      opacity: widget.opacity,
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
    this.windows.set(id, window)
    const contentsId = window.webContents.id
    trustWebContents(contentsId)
    window.on('move', () => this.scheduleSave(id, window))
    window.on('resize', () => this.scheduleSave(id, window))
    window.on('close', () => this.saveBounds(id, window))
    window.on('closed', () => {
      untrustWebContents(contentsId)
      this.windows.delete(id)
    })
    window.once('ready-to-show', () => window.show())
    if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
      const url = new URL(process.env['ELECTRON_RENDERER_URL'])
      url.pathname = '/widget.html'
      url.searchParams.set('widgetId', id)
      void window.loadURL(url.toString())
    } else {
      void window.loadFile(join(__dirname, '../renderer/widget.html'), { query: { widgetId: id } })
    }
  }

  apply(
    id: string,
    patch: {
      x?: number
      y?: number
      width?: number
      height?: number
      opacity?: number
      alwaysOnTop?: boolean
      locked?: boolean
    }
  ): void {
    const window = this.windows.get(id)
    if (!window || window.isDestroyed()) return
    let widget: ReturnType<FloatingWidgetService['get']>
    try {
      widget = this.widgets.get(id)
    } catch {
      return
    }
    if (
      patch.x !== undefined ||
      patch.y !== undefined ||
      patch.width !== undefined ||
      patch.height !== undefined
    ) {
      const bounds = window.getBounds()
      window.setBounds({
        x: patch.x ?? bounds.x,
        y: patch.y ?? bounds.y,
        width: patch.width ?? bounds.width,
        height: patch.height ?? bounds.height
      })
    }
    if (patch.opacity !== undefined) window.setOpacity(widget.opacity)
    if (patch.alwaysOnTop !== undefined) window.setAlwaysOnTop(widget.alwaysOnTop)
    if (patch.locked !== undefined) window.setResizable(!widget.locked)
  }

  close(id: string): void {
    this.windows.get(id)?.close()
    this.windows.delete(id)
  }

  destroyAll(): void {
    for (const timer of this.saveTimers.values()) clearTimeout(timer)
    this.saveTimers.clear()
    for (const [id, window] of this.windows) {
      if (window.isDestroyed()) continue
      this.saveBounds(id, window)
      window.destroy()
    }
    this.windows.clear()
  }

  private scheduleSave(id: string, window: BrowserWindow): void {
    const previous = this.saveTimers.get(id)
    if (previous) clearTimeout(previous)
    const timer = setTimeout(() => {
      this.saveTimers.delete(id)
      if (window.isDestroyed()) return
      this.saveBounds(id, window)
    }, 250)
    this.saveTimers.set(id, timer)
  }

  private saveBounds(id: string, window: BrowserWindow): void {
    const timer = this.saveTimers.get(id)
    if (timer) clearTimeout(timer)
    this.saveTimers.delete(id)
    if (window.isDestroyed()) return
    const bounds = window.getBounds()
    try {
      this.widgets.update({
        id,
        patch: { x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height }
      })
    } catch {
      // Widget may have been pruned (dashboard widget deleted).
    }
  }
}
