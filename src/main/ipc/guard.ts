import type { IpcMainEvent, IpcMainInvokeEvent } from 'electron'

const trustedWebContents = new Set<number>()

export function trustWebContents(id: number): void {
  trustedWebContents.add(id)
}

export function untrustWebContents(id: number): void {
  trustedWebContents.delete(id)
}

export function isTrustedSender(event: IpcMainEvent | IpcMainInvokeEvent): boolean {
  if (!trustedWebContents.has(event.sender.id)) {
    return false
  }

  const url = event.sender.getURL()
  const devUrl = process.env['ELECTRON_RENDERER_URL']

  return devUrl ? url.startsWith(devUrl) : url.startsWith('file://')
}
