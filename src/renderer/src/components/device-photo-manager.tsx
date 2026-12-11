import { useEffect, useState } from 'react'
import { Download, Eye, Loader2, RefreshCw, Trash2, Upload, X } from 'lucide-react'
import type { DeviceRecord } from '@shared/types/project'
import type { DevicePhoto } from '@shared/types/ipc'
import { useI18n } from '../hooks/use-i18n'
import { formatBytes } from '../lib/format'
import { ConfirmDialog } from './confirm-dialog'
import { Button } from './ui'

async function imageFileToJpegBase64(file: File): Promise<string> {
  const image = await createImageBitmap(file)
  const canvas = document.createElement('canvas')
  canvas.width = 480
  canvas.height = 320
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Impossible de préparer cette image.')
  const scale = Math.max(canvas.width / image.width, canvas.height / image.height)
  const width = image.width * scale
  const height = image.height * scale
  context.fillStyle = '#000'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.drawImage(image, (canvas.width - width) / 2, (canvas.height - height) / 2, width, height)
  image.close()
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (result) => (result ? resolve(result) : reject(new Error('Conversion JPEG impossible.'))),
      'image/jpeg',
      0.88
    )
  )
  if (blob.size > 1_500 * 1024) throw new Error('La photo préparée dépasse la limite de 1,5 Mo.')
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () =>
      typeof reader.result === 'string'
        ? resolve(reader.result)
        : reject(new Error('Lecture de la photo impossible.'))
    reader.onerror = () => reject(new Error('Lecture de la photo impossible.'))
    reader.readAsDataURL(blob)
  })
  return dataUrl.slice(dataUrl.indexOf(',') + 1)
}

export function DevicePhotoManager({
  device
}: {
  device: DeviceRecord
}): React.JSX.Element {
  const { t } = useI18n()
  const [photos, setPhotos] = useState<DevicePhoto[] | null>(null)
  const [preview, setPreview] = useState<{ name: string; url: string } | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<string | null>(null)
  const [reloadToken, setReloadToken] = useState(0)

  useEffect(() => {
    let active = true
    void window.nexus.photos.list(device.id).then((result) => {
      if (!active) {
        return
      }
      if (result.ok) {
        setPhotos(result.data)
        setError(null)
      } else {
        setPhotos([])
        setError(result.error.message)
      }
    })
    return () => {
      active = false
    }
  }, [device.id, reloadToken])

  const reload = (): void => {
    setPhotos(null)
    setReloadToken((current) => current + 1)
  }

  const previewPhoto = async (name: string): Promise<void> => {
    setBusy(`preview:${name}`)
    setError(null)
    setNotice(null)
    try {
      const result = await window.nexus.photos.preview(device.id, name)
      if (!result.ok) {
        throw new Error(result.error.message)
      }
      setPreview({
        name,
        url: `data:${result.data.mime};base64,${result.data.base64}`
      })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Aperçu impossible.')
    } finally {
      setBusy(null)
    }
  }

  const uploadPhoto = async (file?: File): Promise<void> => {
    if (!file) {
      return
    }
    setBusy('upload')
    setError(null)
    setNotice(null)
    try {
      const jpegBase64 = await imageFileToJpegBase64(file)
      const result = await window.nexus.photos.upload(device.id, jpegBase64)
      if (!result.ok) {
        throw new Error(result.error.message)
      }
      setNotice(`Photo « ${result.data.name} » envoyée sur la carte SD.`)
      reload()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Envoi de la photo impossible.')
    } finally {
      setBusy(null)
    }
  }

  const deletePhoto = async (): Promise<void> => {
    if (!deleting) {
      return
    }
    setError(null)
    const result = await window.nexus.photos.delete(device.id, deleting)
    if (!result.ok) {
      throw new Error(result.error.message)
    }
    if (preview?.name === deleting) {
      setPreview(null)
    }
    setNotice(`Photo « ${deleting} » supprimée de la carte SD.`)
    reload()
  }

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-medium">{device.name}</p>
          <p className="text-[11px] text-muted">
            {photos === null
              ? 'Lecture de la carte SD…'
              : error
                ? 'Liste indisponible'
                : `${photos.length} photo(s) sur la carte SD`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="ghost" disabled={busy !== null} onClick={reload}>
            <RefreshCw size={14} className={photos === null ? 'animate-spin' : ''} />
            {t('photos.refresh')}
          </Button>
          <label className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-accent px-3.5 py-2 text-xs font-semibold text-[#07131a] hover:opacity-90">
            {busy === 'upload' ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}
            {busy === 'upload' ? t('common.loading') : t('photos.upload')}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              disabled={busy !== null}
              onChange={(event) => {
                void uploadPhoto(event.currentTarget.files?.[0])
                event.currentTarget.value = ''
              }}
            />
          </label>
        </div>
      </div>

      {error ? (
        <p
          role="alert"
          className="rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger"
        >
          {error}
        </p>
      ) : null}
      {notice ? (
        <p className="rounded-lg border border-success/30 bg-success/10 px-3 py-2 text-xs text-success">
          {notice}
        </p>
      ) : null}

      {preview ? (
        <div className="space-y-2 rounded-lg border border-border bg-raised/30 p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="min-w-0 truncate text-xs font-medium">{preview.name}</p>
            <div className="flex shrink-0 items-center gap-1">
              <a
                href={preview.url}
                download={preview.name}
                title={t('photos.download')}
                aria-label={`${t('photos.download')} ${preview.name}`}
                className="rounded p-1.5 text-muted transition-colors hover:bg-raised hover:text-text"
              >
                <Download size={15} />
              </a>
              <button
                type="button"
                aria-label={t('photos.closePreview')}
                title={t('photos.closePreview')}
                onClick={() => setPreview(null)}
                className="rounded p-1.5 text-muted transition-colors hover:bg-raised hover:text-text"
              >
                <X size={15} />
              </button>
            </div>
          </div>
          <img
            src={preview.url}
            alt={`${t('photos.preview')} ${preview.name}`}
            className="max-h-80 max-w-full rounded-lg border border-border object-contain"
          />
        </div>
      ) : null}

      {photos === null || (error !== null && photos.length === 0) ? null : photos.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border px-3 py-4 text-center text-xs text-muted">
          {t('photos.empty')}
        </p>
      ) : (
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {photos.map((photo) => (
            <div
              key={photo.name}
              className="flex min-w-0 items-center gap-2 rounded-lg border border-border bg-raised/40 px-3 py-2"
            >
              <button
                type="button"
                className="min-w-0 flex-1 text-left"
                title={`${t('photos.preview')} ${photo.name}`}
                disabled={busy !== null}
                onClick={() => void previewPhoto(photo.name)}
              >
                <span className="block truncate text-xs text-accent hover:underline">
                  {busy === `preview:${photo.name}` ? `${t('common.loading')}?` : photo.name}
                </span>
                <span className="block text-[10px] text-muted">{formatBytes(photo.size)}</span>
              </button>
              <button
                type="button"
                aria-label={`${t('photos.preview')} ${photo.name}`}
                title={t('photos.preview')}
                className="rounded p-1.5 text-muted transition-colors hover:bg-raised hover:text-text disabled:opacity-50"
                disabled={busy !== null}
                onClick={() => void previewPhoto(photo.name)}
              >
                {busy === `preview:${photo.name}` ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <Eye size={14} />
                )}
              </button>
              <button
                type="button"
                aria-label={`Supprimer ${photo.name}`}
                title={t('photos.delete')}
                className="rounded p-1.5 text-muted transition-colors hover:bg-danger/10 hover:text-danger disabled:opacity-50"
                disabled={busy !== null}
                onClick={() => setDeleting(photo.name)}
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={deleting !== null}
        title={t('photos.deleteTitle')}
        description={
          deleting
            ? t('photos.deleteDesc').replace('{name}', deleting ?? '')
            : ''
        }
        onClose={() => setDeleting(null)}
        onConfirm={deletePhoto}
      />
    </section>
  )
}
