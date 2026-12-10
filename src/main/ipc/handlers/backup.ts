import { IPC_CHANNELS } from '@shared/constants/channels'
import { handle } from '../handle'
import type { BackupService } from '../../services/backup-service'

export function registerBackupHandlers(backup: BackupService): void {
  handle<undefined, { canceled: boolean; path?: string }>(IPC_CHANNELS.BACKUP_EXPORT, null, () =>
    backup.export()
  )
  handle<undefined, { canceled: boolean; restarting?: boolean }>(
    IPC_CHANNELS.BACKUP_RESTORE,
    null,
    () => backup.restore()
  )
  handle<undefined, { canceled: boolean; path?: string }>(IPC_CHANNELS.BACKUP_EXPORT_APP, null, () =>
    backup.exportAppData()
  )
  handle<undefined, { canceled: boolean; path?: string }>(IPC_CHANNELS.BACKUP_IMPORT_APP, null, () =>
    backup.importAppData()
  )
}
