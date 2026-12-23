import { useState } from 'react'
import { actions, type Link, type PadProfile } from '@shared/schemas/links'
import { useSettingsStore } from '../store/settings-store'
import { Button, Card } from './ui'
import { errorMessage } from '../lib/api'
const field = 'rounded-md border border-border bg-bg px-2 py-2 text-xs'
const blank = () => ({ name: '', icon: '', press: [], release: [] })
export function PadEditor({ links }: { links: Link[] }) {
  const profiles = useSettingsStore((s) => s.settings?.padProfiles) ?? []
  const update = useSettingsStore((s) => s.update)
  const [draft, setDraft] = useState<PadProfile>(
    () => profiles[0] ?? { name: 'Profil 1', keys: Array.from({ length: 6 }, blank) }
  )
  const [index, select] = useState(0)
  const [message, setMessage] = useState('')
  const key = draft.keys[index]
  function change(next: PadProfile) {
    setDraft(next)
    setMessage('')
  }
  function patch(value: Partial<typeof key>) {
    change({ ...draft, keys: draft.keys.map((k, i) => (i === index ? { ...k, ...value } : k)) })
  }
  async function save() {
    const name = draft.name.trim()
    if (!name || draft.keys.some((k) => [...k.press, ...k.release].some((a) => !a.value.trim())))
      return setMessage('Renseigne le nom et les valeurs des actions.')
    try {
      await update({
        padProfiles: [...profiles.filter((p) => p.name !== name), { ...draft, name }]
      })
      setMessage('Profil enregistré localement.')
    } catch (e) {
      setMessage(errorMessage(e))
    }
  }
  return (
    <Card className="p-5 text-xs">
      <details>
        <summary className="cursor-pointer text-sm font-semibold">
          Macropad · Préparer les profils
        </summary>
        <p className="my-3 text-muted">
          Les affectations sont enregistrées sans exécution. Change le nom pour créer une copie.
          Enregistrer remplace le profil du même nom.
        </p>
        <div className="flex flex-wrap gap-2">
          {profiles.map((p) => (
            <Button
              key={p.name}
              onClick={() => {
                change(p)
                select(0)
              }}
            >
              {p.name}
            </Button>
          ))}
        </div>
        <div className="my-3 flex flex-wrap items-center gap-3">
          <input
            aria-label="Nom du profil"
            className={field}
            maxLength={48}
            value={draft.name}
            onChange={(e) => change({ ...draft, name: e.target.value })}
          />
          <label>
            Touches{' '}
            <input
              className={field}
              type="number"
              min={1}
              max={128}
              value={draft.keys.length}
              onChange={(e) => {
                const count = Number(e.target.value)
                if (Number.isInteger(count) && count > 0 && count <= 128) {
                  select(0)
                  change({
                    ...draft,
                    keys: Array.from({ length: count }, (_, i) => draft.keys[i] ?? blank())
                  })
                }
              }}
            />
          </label>
          <Button variant="primary" onClick={() => void save()}>
            Enregistrer le profil
          </Button>
          {message}
        </div>
        <div className="grid grid-cols-4 gap-2 xl:grid-cols-6">
          {draft.keys.map((k, i) => (
            <button
              type="button"
              className={
                'truncate rounded-lg border p-3 ' +
                (links.some((l) => l.key?.down && l.key.index === i)
                  ? 'bg-accent text-white'
                  : i === index
                    ? 'border-accent bg-accent-soft'
                    : 'border-border bg-raised')
              }
              key={i}
              onClick={() => select(i)}
            >
              {k.icon} {k.name || 'Touche ' + (i + 1)}
            </button>
          ))}
        </div>
        <div className="my-3 flex gap-2">
          <input
            className={field}
            placeholder="Nom de touche"
            maxLength={48}
            value={key.name}
            onChange={(e) => patch({ name: e.target.value })}
          />
          <input
            className={field}
            placeholder="Icône ou emoji"
            maxLength={16}
            value={key.icon}
            onChange={(e) => patch({ icon: e.target.value })}
          />
        </div>
        {(['press', 'release'] as const).map((event) => (
          <div key={event} className="space-y-2 py-1">
            <Button
              disabled={key[event].length >= 32}
              onClick={() => patch({ [event]: [...key[event], { type: 'Raccourci', value: '' }] })}
            >
              + Action {event === 'press' ? 'à l’appui' : 'au relâchement'}
            </Button>
            {key[event].map((action, i) => (
              <div key={i} className="flex gap-2">
                <select
                  className={field}
                  value={action.type}
                  onChange={(e) =>
                    patch({
                      [event]: key[event].map((a, j) =>
                        j === i ? { ...a, type: e.target.value } : a
                      )
                    })
                  }
                >
                  {actions.map((a) => (
                    <option key={a}>{a}</option>
                  ))}
                </select>
                <input
                  className={field + ' flex-1'}
                  maxLength={512}
                  placeholder="Combinaison, chemin ou commande"
                  value={action.value}
                  onChange={(e) =>
                    patch({
                      [event]: key[event].map((a, j) =>
                        j === i ? { ...a, value: e.target.value } : a
                      )
                    })
                  }
                />
                <Button onClick={() => patch({ [event]: key[event].filter((_, j) => j !== i) })}>
                  Retirer
                </Button>
              </div>
            ))}
          </div>
        ))}
      </details>
    </Card>
  )
}
