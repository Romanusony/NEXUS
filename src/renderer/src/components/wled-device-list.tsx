import { useCallback, useEffect, useState } from 'react'
import { Lightbulb, RefreshCw, Settings2 } from 'lucide-react'
import type { Settings } from '@shared/schemas/settings'
import type { WledStatusInfo } from '@shared/types/ipc'
import { Badge } from './ui'
import { useI18n } from '../hooks/use-i18n'

type WledStrip = Settings['wledStrips'][number]

export function WledDeviceList({
  strips,
  onOpen
}: {
  strips: WledStrip[]
  onOpen: (strip: WledStrip) => void
}): React.JSX.Element {
  const { t } = useI18n()
  const [statuses, setStatuses] = useState<Record<string, WledStatusInfo>>({})
  const [checking, setChecking] = useState(false)

  const refresh = useCallback(async (): Promise<void> => {
    if (strips.length === 0) return
    setChecking(true)
    try {
      const results = await Promise.all(
        strips.map(async (strip) => {
          const result = await window.nexus.wled.getStatus({ host: strip.host })
          return [strip.host, result.ok ? result.data : null] as const
        })
      )
      setStatuses(
        Object.fromEntries(results.filter(([, value]) => value !== null)) as Record<
          string,
          WledStatusInfo
        >
      )
    } finally {
      setChecking(false)
    }
  }, [strips])

  useEffect(() => {
    const initial = setTimeout(() => void refresh(), 0)
    const timer = setInterval(() => void refresh(), 15000)
    return () => {
      clearTimeout(initial)
      clearInterval(timer)
    }
  }, [refresh])

  if (strips.length === 0) {
    return (
      <p className="px-5 py-6 text-xs text-muted">
        Aucune bande WLED configurée. Ajoute-en une depuis la page WLED.
      </p>
    )
  }

  return (
    <div>
      <div className="flex items-center justify-end border-b border-border px-5 py-2">
        <button
          type="button"
          onClick={() => void refresh()}
          disabled={checking}
          className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] text-muted transition-colors hover:bg-raised hover:text-text disabled:opacity-50"
        >
          <RefreshCw size={12} className={checking ? 'animate-spin' : ''} />
          Actualiser l’état
        </button>
      </div>
      <ul className="divide-y divide-border">
        {strips.map((strip) => {
          const status = statuses[strip.host]
          const state = !status
            ? checking
              ? 'checking'
              : 'offline'
            : status.online
              ? 'online'
              : 'offline'
          return (
            <li
              key={strip.id}
              className="flex flex-wrap items-center gap-4 px-5 py-3.5 transition-colors hover:bg-raised/40"
            >
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-raised text-accent">
                <Lightbulb size={17} strokeWidth={1.8} />
              </span>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="truncate text-sm font-medium">{strip.name}</p>
                  <Badge
                    tone={
                      state === 'online' ? 'success' : state === 'offline' ? 'danger' : 'neutral'
                    }
                  >
                    {state === 'online'
                      ? 'En ligne'
                      : state === 'offline'
                        ? 'Hors ligne'
                        : 'Vérification…'}
                  </Badge>
                  <Badge tone="neutral">WLED · HTTP</Badge>
                </div>
                <p className="mt-0.5 truncate font-mono text-[11px] text-muted">
                  {strip.host}
                  {status?.version ? ` · WLED ${status.version}` : ''}
                  {status?.mac ? ` · ${status.mac}` : ''}
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] text-muted">
                  {status?.online ? (
                    <>
                      <span className="rounded-md bg-raised px-2 py-1 tabular-nums">
                        Alimentation : {status.on === null ? '—' : status.on ? 'Allumé' : 'Éteint'}
                      </span>
                      <span className="rounded-md bg-raised px-2 py-1 tabular-nums">
                        Luminosité : {status.brightness === null ? '—' : `${status.brightness}/255`}
                      </span>
                      {status.ledCount !== null ? (
                        <span className="rounded-md bg-raised px-2 py-1 tabular-nums">
                          {status.ledCount} LED
                        </span>
                      ) : null}
                      {status.presetCount !== null ? (
                        <span className="rounded-md bg-raised px-2 py-1 tabular-nums">
                          {status.presetCount} préréglages
                        </span>
                      ) : null}
                    </>
                  ) : status?.error ? (
                    <span className="truncate text-danger" title={status.error}>
                      {status.error}
                    </span>
                  ) : (
                    <span>
                      {checking ? 'Interrogation de l’appareil…' : 'Appareil inaccessible'}
                    </span>
                  )}
                  <span className="rounded-md bg-raised px-2 py-1">
                    {strip.favorites.length} favoris · {strip.presets.length} presets NEXUS
                  </span>
                </div>
              </div>

              <div className="hidden min-w-32 text-right text-[11px] leading-relaxed text-muted sm:block">
                <p>
                  {strip.id.startsWith('mdns-')
                    ? 'Détecté · à ajouter'
                    : strip.groupId
                      ? 'Groupe configuré'
                      : 'Autonome'}
                </p>
                <p>{strip.projectId ? 'Rattaché à un projet' : 'Sans projet'}</p>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label={`Paramètres ${strip.name}`}
                  title={t('device.manage')}
                  onClick={() => onOpen(strip)}
                  className="rounded-lg p-2 text-muted transition-colors hover:bg-accent-soft hover:text-accent"
                >
                  <Settings2 size={15} />
                </button>
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
