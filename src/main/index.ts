import { app } from 'electron'
import { NexusApplication } from './app/bootstrap'
import { initLogger, log } from './core/logger'

app.setName('NEXUS')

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

  app.on('before-quit', () => {
    nexus.shutdown()
  })

  nexus.start().catch((error) => {
    log.error('Failed to start NEXUS', error)
    app.quit()
  })
}
