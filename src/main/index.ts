import { app } from 'electron'
import { NexusApplication } from './app/bootstrap'
import { initLogger, log } from './core/logger'

import { join } from 'node:path'
app.setName('NEXUS')
app.setPath('userData', join(app.getPath('appData'), 'NEXUS'))
app.setAppUserModelId('com.nexus.controlcenter')

if (process.env['NEXUS_E2E_USER_DATA']) {
  app.setPath('userData', process.env['NEXUS_E2E_USER_DATA'])
}

const hasSingleInstanceLock = app.requestSingleInstanceLock()

if (!hasSingleInstanceLock) {
  app.quit()
} else {
  initLogger()

  const nexus = new NexusApplication()

  app.on('second-instance', () => {
    nexus.showMainWindow()
  })

  app.on('activate', () => {
    nexus.showMainWindow()
  })

  app.on('window-all-closed', () => {
    app.quit()
  })

  let shutdownComplete = false
  let shutdownPromise: Promise<void> | null = null
  app.on('before-quit', (event) => {
    if (shutdownComplete) return
    event.preventDefault()
    shutdownPromise ??= nexus
      .shutdown()
      .catch((error: unknown) => log.error('Failed to shut down NEXUS cleanly', error))
      .finally(() => {
        shutdownComplete = true
        app.quit()
      })
  })

  nexus.start().catch((error) => {
    log.error('Failed to start NEXUS', error)
    app.quit()
  })
}
