import { useCallback, useEffect, useRef, useState } from 'react'
import { AlertCircle, Check, Download, ExternalLink, LoaderCircle, RotateCw, Sparkles } from 'lucide-react'
import type { AppUpdateInfo, AppUpdateProgress } from '@shared/types/ipc'
import { Modal } from './modal'
import { Button } from './ui'
import { useSettingsStore } from '../store/settings-store'

type UpdateState = 'checking' | 'available' | 'error' | 'downloading'

export function UpdateNotification(): React.JSX.Element | null {
  const settings = useSettingsStore((state) => state.settings)
  const checkedThisSession = useRef(false)
  const [state, setState] = useState<UpdateState>('checking')
  const [update, setUpdate] = useState<AppUpdateInfo | null>(null)
  const [progress, setProgress] = useState<AppUpdateProgress | null>(null)
  const [error, setError] = useState('')
  const [errorAction, setErrorAction] = useState<'check' | 'download'>('check')
  const [dismissed, setDismissed] = useState(false)

  const checkForUpdate = useCallback(async () => {
    setState('checking')
    setError('')
    const result = await window.nexus.app.checkForUpdate()
    if (!result.ok) {
      setError(result.error.message)
      setErrorAction('check')
      setState('error')
      return
    }
    setUpdate(result.data.update)
    if (result.data.update) setState('available')
    else setDismissed(true)
  }, [])

  useEffect(() => {
    if (!settings || checkedThisSession.current) return
    checkedThisSession.current = true
    void checkForUpdate().catch((cause: unknown) => {
      setError(cause instanceof Error ? cause.message : 'La vérification a échoué.')
      setErrorAction('check')
      setState('error')
    })
  }, [settings, checkForUpdate])

  useEffect(
    () => window.nexus.app.onUpdateProgress(setProgress),
    []
  )

  const downloadUpdate = async (): Promise<void> => {
    setState('downloading')
    setProgress({ percent: 0, transferred: 0, total: update?.assetSize ?? null })
    setError('')
    try {
      const result = await window.nexus.app.downloadUpdate()
      if (!result.ok) throw new Error(result.error.message)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Le téléchargement a échoué.')
      setErrorAction('download')
      setState('error')
    }
  }

  const retry = (): void => {
    if (errorAction === 'download') void downloadUpdate()
    else {
      setDismissed(false)
      void checkForUpdate().catch((cause: unknown) => {
        setError(cause instanceof Error ? cause.message : 'La vérification a échoué.')
        setErrorAction('check')
        setState('error')
      })
    }
  }

  const open = !dismissed && (state === 'available' || state === 'error' || state === 'downloading')
  const close = (): void => {
    if (state !== 'downloading') setDismissed(true)
  }
  const transferredText = progress
    ? `${(progress.transferred / (1024 * 1024)).toFixed(1)} Mo${progress.total ? ` / ${(progress.total / (1024 * 1024)).toFixed(1)} Mo` : ''}`
    : ''

  if (!open) return null

  return (
    <Modal
      open={open}
      title={state === 'error' ? 'Mise à jour indisponible' : 'Une mise à jour est disponible'}
      description={update ? `NEXUS ${update.version} · version actuelle ${update.currentVersion}` : undefined}
      onClose={close}
      size="md"
      footer={
        state === 'error' ? (
          <>
            <Button onClick={close}>Plus tard</Button>
            <Button variant="primary" onClick={retry}>
              <RotateCw size={14} /> Réessayer
            </Button>
          </>
        ) : state === 'downloading' ? (
          <Button disabled>
            <LoaderCircle size={14} className="animate-spin" /> Téléchargement…
          </Button>
        ) : (
          <>
            <Button onClick={close}>Plus tard</Button>
            <Button variant="primary" onClick={() => void downloadUpdate()}>
              <Download size={14} /> Mettre à jour
            </Button>
          </>
        )
      }
    >
      {state === 'error' ? (
        <div className="flex gap-3 rounded-xl border border-danger/20 bg-danger/5 p-4 text-sm">
          <AlertCircle size={18} className="mt-0.5 shrink-0 text-danger" />
          <div>
            <p className="font-medium">La mise à jour n’a pas pu être vérifiée ou téléchargée.</p>
            <p className="mt-1 text-xs leading-relaxed text-muted">{error}</p>
          </div>
        </div>
      ) : state === 'downloading' ? (
        <div className="py-2">
          <div className="flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-xl bg-accent-soft text-accent">
              <LoaderCircle size={20} className="animate-spin" />
            </span>
            <div>
              <p className="text-sm font-medium">Téléchargement de NEXUS {update?.version}</p>
              <p className="mt-1 text-xs text-muted">L’application va se fermer pour installer la mise à jour.</p>
            </div>
          </div>
          <div
            className="mt-5 h-2 overflow-hidden rounded-full bg-raised"
            role="progressbar"
            aria-label="Téléchargement de la mise à jour"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress?.percent ?? undefined}
          >
            <div
              className="h-full rounded-full bg-accent transition-[width] duration-200"
              style={{ width: `${progress?.percent ?? 0}%` }}
            />
          </div>
          <p className="mt-2 text-right text-xs text-muted">
            {progress?.percent === null ? 'Téléchargement en cours…' : `${progress?.percent ?? 0}%`}
            {transferredText ? ` · ${transferredText}` : ''}
          </p>
        </div>
      ) : (
        <>
          <div className="flex items-center gap-3 rounded-xl border border-accent/20 bg-accent-soft/40 p-4">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
              <Sparkles size={20} />
            </span>
            <div>
              <p className="text-sm font-semibold">NEXUS {update?.version}</p>
              <p className="mt-0.5 text-xs text-muted">Améliorations et corrections disponibles.</p>
            </div>
          </div>
          <div className="mt-4">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">Nouveautés</h3>
            {update?.notes.length ? (
              <ul className="mt-2 space-y-2">
                {update.notes.map((note, index) => (
                  <li key={`${index}-${note}`} className="flex gap-2 text-sm leading-relaxed">
                    <Check size={15} className="mt-0.5 shrink-0 text-success" />
                    <span>{note}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-muted">Consultez les notes de version pour le détail.</p>
            )}
          </div>
          <a
            href={update?.releaseUrl}
            target="_blank"
            rel="noreferrer"
            className="mt-4 inline-flex items-center gap-1.5 text-xs text-accent hover:underline"
          >
            Notes de version complètes <ExternalLink size={12} />
          </a>
        </>
      )}
    </Modal>
  )
}
