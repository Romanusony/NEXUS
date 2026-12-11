import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import { errorMessage } from '../lib/api'
import { Modal } from './modal'
import { Button } from './ui'
import { useI18n } from '../hooks/use-i18n'

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  onClose,
  onConfirm
}: {
  open: boolean
  title: string
  description: string
  confirmLabel?: string
  onClose: () => void
  onConfirm: () => Promise<void>
}): React.JSX.Element | null {
  if (!open) {
    return null
  }

  return (
    <ConfirmDialogContent
      key={`${title}-${description}`}
      title={title}
      description={description}
      confirmLabel={confirmLabel}
      onClose={onClose}
      onConfirm={onConfirm}
    />
  )
}

function ConfirmDialogContent({
  title,
  description,
  confirmLabel,
  onClose,
  onConfirm
}: {
  title: string
  description: string
  confirmLabel?: string
  onClose: () => void
  onConfirm: () => Promise<void>
}): React.JSX.Element {
  const { t } = useI18n()
  const [working, setWorking] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const confirm = async (): Promise<void> => {
    setError(null)
    setWorking(true)
    try {
      await onConfirm()
      onClose()
    } catch (cause) {
      setError(errorMessage(cause))
    } finally {
      setWorking(false)
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={title}
      size="sm"
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose} disabled={working}>
            {t('common.cancel')}
          </Button>
          <Button
            type="button"
            variant="primary"
            onClick={() => void confirm()}
            disabled={working}
            className="bg-danger! text-white! hover:opacity-90"
          >
            {working ? <Loader2 size={14} className="animate-spin" /> : null}
            {confirmLabel ?? t('common.delete')}
          </Button>
        </>
      }
    >
      <p className="text-sm leading-relaxed text-muted">{description}</p>
      {error ? (
        <div className="mt-3 rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger">
          {error}
        </div>
      ) : null}
    </Modal>
  )
}
