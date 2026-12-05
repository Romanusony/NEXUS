import log from 'electron-log/main'
import { is } from '@electron-toolkit/utils'

export function initLogger(): void {
  log.transports.file.level = 'info'
  log.transports.file.maxSize = 5 * 1024 * 1024
  log.transports.console.level = is.dev ? 'debug' : 'info'
  log.errorHandler.startCatching()

  if (is.dev) {
    log.eventLogger.startLogging()
  }
}

export { log }
