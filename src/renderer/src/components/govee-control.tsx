import { useState, type CSSProperties } from 'react'
import type { Link, LinkRequest } from '@shared/schemas/links'
import type { WidgetRenderProps } from './dashboard-widgets'
import { Badge, Button, Card } from './ui'
import { request, statusLabel, useLinks } from '../hooks/use-links'
import { errorMessage } from '../lib/api'

type Preset = { id: string; name: string; color: string }
const presetKey = 'nexus.govee.presets.v1'
const defaults = [
  ['Blanc chaud', '#ffd6a0'],
  ['Bleu', '#3989ff'],
  ['Turquoise', '#22d3ee'],
  ['Violet', '#a78bfa'],
  ['Rose', '#fb7185']
]

function readPresets(): Preset[] {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(presetKey) ?? '[]')
    return Array.isArray(data)
      ? data.filter(
          (p): p is Preset =>
            typeof p?.id === 'string' &&
            typeof p.name === 'string' &&
            typeof p.color === 'string' &&
            /^#[0-9a-f]{6}$/i.test(p.color)
        )
      : []
  } catch {
    return []
  }
}

export function GoveeWidget({ config }: WidgetRenderProps) {
  const link = useLinks().find((l) => l.id === config.goveeId)
  return (
    <Card className="h-full overflow-auto p-3">
      {link ? (
        <GoveeControl link={link} title={config.title} compact />
      ) : (
        <p className="text-xs text-muted">Bandeau absent. Vérifie la page Govee.</p>
      )}
    </Card>
  )
}
export function GoveeControl({
  link: l,
  title,
  compact
}: {
  link: Link
  title?: string
  compact?: boolean
}) {
  const [smooth, fade] = useState(false)
  const [rgb, setRgb] = useState('#22d3ee')
  const [brightness, setBrightness] = useState<number>()
  const [presets, setPresets] = useState(readPresets)
  const [editing, setEditing] = useState<string>()
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const ready = l.status === 'ready'
  function run(r: LinkRequest) {
    setError('')
    void request(r).catch((e) => setError(errorMessage(e)))
  }
  const send = (value: string | boolean | number) => run({ op: 'light', id: l.id, value, smooth })
  const level = brightness ?? l.brightness
  function applyColor(color: string) {
    setRgb(color)
    send(color)
  }
  function changePresets(update: (current: Preset[]) => Preset[]) {
    try {
      const next = update(readPresets())
      localStorage.setItem(presetKey, JSON.stringify(next))
      setPresets(next)
      setEditing(undefined)
      setName('')
      setError('')
    } catch (e) {
      setError(errorMessage(e))
    }
  }
  return (
    <div className="space-y-3 text-xs">
      <div className="flex flex-wrap items-center gap-2">
        <strong className="mr-auto">{title || l.model + ' · ' + l.id.slice(-4)}</strong>
        <Badge tone={ready ? 'success' : 'neutral'}>{statusLabel[l.status]}</Badge>
        {!compact && (
          <span className="font-mono text-muted">
            {l.id} · {l.saved ? 'Mémorisé' : 'Détecté'}
          </span>
        )}
        {l.retry ? (
          <Button variant="subtle" onClick={() => run({ op: 'disconnect', id: l.id })}>
            Déconnecter
          </Button>
        ) : (
          <Button variant="primary" onClick={() => run({ op: 'connect', id: l.id })}>
            Connecter
          </Button>
        )}
        {!compact && l.saved && (
          <Button variant="subtle" onClick={() => run({ op: 'forget', id: l.id })}>
            Oublier
          </Button>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button disabled={!ready} onClick={() => send(true)}>
          Allumer
        </Button>
        <Button disabled={!ready} onClick={() => send(false)}>
          Éteindre
        </Button>
        <input
          aria-label="Couleur RGB"
          type="color"
          className="h-8 w-10 cursor-pointer bg-transparent"
          value={rgb}
          onChange={(e) => setRgb(e.target.value)}
        />
        <Button disabled={!ready} onClick={() => send(rgb)}>
          Appliquer la couleur
        </Button>
        {!compact && (
          <label>
            <input type="checkbox" checked={smooth} onChange={(e) => fade(e.target.checked)} />{' '}
            Fondu RGB après la première couleur
          </label>
        )}
        <label className="grid min-w-40 flex-1 gap-1">
          <span className="flex justify-between gap-3">
            Luminosité{' '}
            <strong className="tabular-nums">{level === undefined ? '—' : level + '%'}</strong>
          </span>
          <input
            className="govee-brightness"
            type="range"
            disabled={!ready}
            min="1"
            max="100"
            value={level ?? 1}
            style={{ '--level': ((level ?? 1) - 1) / 0.99 + '%' } as CSSProperties}
            onChange={(e) => {
              const next = e.currentTarget.valueAsNumber
              setBrightness(next)
              send(next)
            }}
          />
        </label>
      </div>
      <div className="flex flex-wrap gap-2" aria-label="Préréglages de couleur">
        {[...defaults.map(([name, color]) => ({ id: color, name, color })), ...presets].map((p) => (
          <button
            key={p.id}
            type="button"
            disabled={!ready}
            title={p.name}
            aria-label={'Appliquer ' + p.name}
            aria-pressed={rgb === p.color}
            className="size-8 rounded-full border border-border focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent aria-pressed:ring-2 aria-pressed:ring-accent disabled:opacity-50"
            style={{ backgroundColor: p.color }}
            onClick={() => applyColor(p.color)}
          />
        ))}
      </div>
      {!compact && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <input
              aria-label="Nom de la couleur favorite"
              placeholder="Nom du favori"
              maxLength={48}
              className="rounded-lg border border-border bg-bg px-2 py-1.5"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <Button
              disabled={!name.trim()}
              onClick={() =>
                changePresets((current) =>
                  editing
                    ? current.map((p) =>
                        p.id === editing ? { ...p, name: name.trim(), color: rgb } : p
                      )
                    : [...current, { id: crypto.randomUUID(), name: name.trim(), color: rgb }]
                )
              }
            >
              {editing ? 'Enregistrer la modification' : 'Ajouter aux favoris'}
            </Button>
            {editing && (
              <Button
                onClick={() => {
                  setEditing(undefined)
                  setName('')
                }}
              >
                Annuler
              </Button>
            )}
          </div>
          {presets.map((p) => (
            <div className="flex flex-wrap items-center gap-2" key={p.id}>
              <span className="mr-auto">{p.name}</span>
              <Button
                onClick={() => {
                  setEditing(p.id)
                  setName(p.name)
                  setRgb(p.color)
                }}
              >
                Modifier
              </Button>
              <Button
                onClick={() =>
                  changePresets((current) => current.filter((item) => item.id !== p.id))
                }
              >
                Supprimer
              </Button>
            </div>
          ))}
        </div>
      )}
      <p className="text-muted">
        {ready && l.log.length ? l.log.at(-1) : 'Les réglages indiquent les valeurs à envoyer.'}
      </p>
      {(error || l.error) && (
        <p role="alert" className="text-danger">
          {error || l.error}
        </p>
      )}
    </div>
  )
}
