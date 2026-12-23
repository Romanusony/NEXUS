import { useCallback, useEffect, useState } from 'react'
import { BellRing, Plus, RefreshCw, Send, Trash2 } from 'lucide-react'
import type { ReminderRecord, ReminderRecurrence } from '@shared/schemas/reminder'
import { Badge, Button, Card, CardHeader } from './ui'
import { errorMessage, unwrap } from '../lib/api'
import { formatDateTime } from '../lib/format'

const deliveryLabel = (status?: string) => {
  switch (status) {
    case 'sent':
      return 'confirmé'
    case 'disabled':
      return 'désactivé'
    case 'failed':
      return 'échec'
    case 'unsupported':
      return 'indisponible'
    default:
      return 'non confirmé'
  }
}

const DAY_LABELS = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam']

function toInputValue(timestamp: number): string {
  const date = new Date(timestamp)
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function recurrenceLabel(recurrence: ReminderRecurrence): string {
  return recurrence === 'daily'
    ? 'Quotidien'
    : recurrence === 'weekly'
      ? 'Hebdomadaire'
      : 'Une fois'
}

/** Gestion des rappels programmés (NTFY + notification système, persistés au redémarrage). */
export function RemindersSection(): React.JSX.Element {
  const [reminders, setReminders] = useState<ReminderRecord[]>([])
  const [title, setTitle] = useState('Rappel NEXUS')
  const [message, setMessage] = useState('Vérifie tes appareils NEXUS.')
  const [dueAt, setDueAt] = useState(() => toInputValue(Date.now() + 60_000))
  const [recurrence, setRecurrence] = useState<ReminderRecurrence>('none')
  const [daysOfWeek, setDaysOfWeek] = useState<number[]>([0, 1, 2, 3, 4, 5, 6])
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState<{ tone: 'success' | 'danger'; message: string } | null>(null)

  const refresh = useCallback(async (): Promise<void> => {
    try {
      const list = await unwrap(window.nexus.reminders.list())
      setReminders(list.filter((r) => !r.legacySchedule))
    } catch (cause) {
      setStatus({ tone: 'danger', message: errorMessage(cause) })
    }
  }, [])

  useEffect(() => {
    const initial = setTimeout(() => void refresh(), 0)
    const timer = setInterval(() => void refresh(), 5000)
    return () => {
      clearTimeout(initial)
      clearInterval(timer)
    }
  }, [refresh])

  const create = async (): Promise<void> => {
    setBusy(true)
    setStatus(null)
    try {
      const parsed = new Date(dueAt).getTime()
      await unwrap(
        window.nexus.reminders.create({
          title: title.trim(),
          message: message.trim(),
          dueAt: parsed,
          recurrence,
          daysOfWeek,
          enabled: true
        })
      )
      setStatus({ tone: 'success', message: 'Rappel enregistré.' })
      await refresh()
    } catch (cause) {
      setStatus({ tone: 'danger', message: errorMessage(cause) })
    } finally {
      setBusy(false)
    }
  }

  const toggle = async (reminder: ReminderRecord): Promise<void> => {
    setStatus(null)
    try {
      await unwrap(window.nexus.reminders.update(reminder.id, { enabled: !reminder.enabled }))
      await refresh()
    } catch (cause) {
      setStatus({ tone: 'danger', message: errorMessage(cause) })
    }
  }

  const remove = async (id: string): Promise<void> => {
    setStatus(null)
    try {
      await unwrap(window.nexus.reminders.remove(id))
      await refresh()
    } catch (cause) {
      setStatus({ tone: 'danger', message: errorMessage(cause) })
    }
  }

  const test = async (): Promise<void> => {
    setBusy(true)
    setStatus(null)
    try {
      const result = await unwrap(window.nexus.reminders.test())
      setStatus({
        tone: result.ntfy !== 'Envoyé' || result.native !== 'Affichée' ? 'danger' : 'success',
        message: `NTFY : ${result.ntfy} · Windows : ${result.native}`
      })
    } catch (cause) {
      setStatus({ tone: 'danger', message: errorMessage(cause) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card>
      <CardHeader
        title="Rappels programmés"
        description="Laisse NEXUS ouvert ou réduit dans la zone de notification. Active ntfy et enregistre ton topic pour recevoir aussi les rappels sur ton téléphone."
        action={
          <div className="flex items-center gap-2">
            <Badge tone="neutral">{reminders.length}</Badge>
            <Button variant="subtle" onClick={() => void refresh()}>
              <RefreshCw size={13} />
              Actualiser
            </Button>
            <Button variant="primary" disabled={busy} onClick={() => void test()}>
              <Send size={13} />
              Tester NTFY + Windows
            </Button>
          </div>
        }
      />
      <div className="space-y-5 px-5 py-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <label className="flex flex-col gap-1 text-[11px] text-muted">
            Titre
            <input
              value={title}
              maxLength={120}
              onChange={(e) => setTitle(e.target.value)}
              className={inputClass}
            />
          </label>
          <label className="flex flex-col gap-1 text-[11px] text-muted sm:col-span-2">
            Message
            <input
              value={message}
              maxLength={240}
              onChange={(e) => setMessage(e.target.value)}
              className={inputClass}
            />
          </label>
          <label className="flex flex-col gap-1 text-[11px] text-muted">
            Date et heure
            <input
              type="datetime-local"
              value={dueAt}
              onChange={(e) => setDueAt(e.target.value)}
              className={inputClass}
            />
          </label>
          <label className="flex flex-col gap-1 text-[11px] text-muted">
            Récurrence
            <select
              value={recurrence}
              onChange={(e) => setRecurrence(e.target.value as ReminderRecurrence)}
              className={inputClass}
            >
              <option value="none">Une fois</option>
              <option value="daily">Chaque jour</option>
              <option value="weekly">Chaque semaine</option>
            </select>
          </label>
        </div>

        {recurrence === 'daily' ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] text-muted">Jours :</span>
            {DAY_LABELS.map((label, index) => {
              const active = daysOfWeek.includes(index)
              return (
                <button
                  key={label}
                  type="button"
                  aria-pressed={active}
                  onClick={() =>
                    setDaysOfWeek((current) =>
                      active
                        ? current.filter((value) => value !== index)
                        : [...current, index].sort()
                    )
                  }
                  className={`rounded-md border px-2.5 py-1 text-xs ${active ? 'border-accent bg-accent-soft text-accent' : 'border-border text-muted'}`}
                >
                  {label}
                </button>
              )
            })}
          </div>
        ) : null}

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="subtle"
            disabled={busy || !title.trim() || !message.trim() || !dueAt}
            onClick={() => void create()}
          >
            <Plus size={14} />
            Ajouter le rappel
          </Button>
          {status ? (
            <p
              role="status"
              className={`text-xs ${status.tone === 'success' ? 'text-success' : 'text-danger'}`}
            >
              {status.message}
            </p>
          ) : null}
        </div>

        <div className="divide-y divide-border rounded-lg border border-border">
          {reminders.length === 0 ? (
            <p className="px-3 py-4 text-xs text-muted">Aucun rappel programmé.</p>
          ) : (
            reminders.map((reminder) => (
              <div key={reminder.id} className="flex flex-wrap items-center gap-3 px-3 py-3">
                <BellRing size={15} className="shrink-0 text-accent" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-xs font-medium text-primary">{reminder.title}</p>
                    <Badge tone={reminder.enabled ? 'success' : 'neutral'}>
                      {reminder.recurrence === 'none' && reminder.lastFiredAt === reminder.dueAt
                        ? 'Terminé'
                        : reminder.enabled
                          ? 'Actif'
                          : 'Désactivé'}
                    </Badge>
                    <Badge tone="neutral">{recurrenceLabel(reminder.recurrence)}</Badge>
                    {reminder.delivery && (
                      <span className="text-[11px] text-muted">
                        ntfy · {deliveryLabel(reminder.delivery.ntfy)} / Windows ·{' '}
                        {deliveryLabel(reminder.delivery.native)}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 truncate text-xs text-muted">{reminder.message}</p>
                  <p className="mt-1 text-[11px] text-muted">
                    Échéance : {formatDateTime(reminder.dueAt)}
                    {reminder.recurrence === 'daily'
                      ? ` · ${reminder.daysOfWeek.map((d) => DAY_LABELS[d]).join(', ')}`
                      : ''}
                    {reminder.lastFiredAt
                      ? ` · Dernière échéance traitée : ${formatDateTime(reminder.lastFiredAt)}`
                      : ' · Jamais envoyé'}
                    {reminder.nextDueAt
                      ? ` · Prochain : ${formatDateTime(reminder.nextDueAt)}`
                      : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={
                      reminder.recurrence === 'none' && reminder.lastFiredAt === reminder.dueAt
                    }
                    role="switch"
                    aria-checked={reminder.enabled}
                    aria-label={`${reminder.enabled ? 'Désactiver' : 'Activer'} ${reminder.title}`}
                    onClick={() => void toggle(reminder)}
                    className={`relative h-6 w-11 shrink-0 rounded-full border transition-colors ${reminder.enabled ? 'border-transparent bg-accent' : 'border-border bg-raised'}`}
                  >
                    <span
                      className={`absolute top-0.5 size-4.5 rounded-full bg-white shadow-sm transition-all ${reminder.enabled ? 'left-[22px]' : 'left-0.5'}`}
                    />
                  </button>
                  <button
                    type="button"
                    aria-label={`Supprimer ${reminder.title}`}
                    onClick={() => void remove(reminder.id)}
                    className="rounded-lg p-2 text-muted hover:bg-danger/10 hover:text-danger"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </Card>
  )
}

const inputClass =
  'rounded-md border border-border bg-base px-2.5 py-2 text-xs text-primary outline-none focus:border-accent'
