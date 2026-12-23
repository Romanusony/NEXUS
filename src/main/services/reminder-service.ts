import { Notification } from 'electron'
import { randomUUID } from 'node:crypto'
import type {
  ReminderInput,
  ReminderPatch,
  ReminderRecurrence,
  ReminderRecord
} from '@shared/schemas/reminder'
import { AppError } from '../core/errors'
import { log } from '../core/logger'
import type { NexusDatabase } from '../db/database'
import type { SettingsService } from './settings-service'
import type { NtfyService } from './ntfy-service'

interface ReminderRow {
  id: string
  title: string
  message: string
  due_at: number
  recurrence: ReminderRecurrence
  days_json: string
  enabled: number
  legacy: number
  last_fired_at: number | null
  created_at: number
  updated_at: number
}

const CATCHUP_MS = 48 * 60 * 60 * 1000
const DAY_MS = 24 * 60 * 60 * 1000
const TICK_MS = 15_000

function parseDays(json: string): number[] {
  try {
    const parsed: unknown = JSON.parse(json)
    if (Array.isArray(parsed)) {
      return parsed.filter(
        (value): value is number => typeof value === 'number' && value >= 0 && value <= 6
      )
    }
  } catch {
    /* valeur par défaut */
  }
  return [0, 1, 2, 3, 4, 5, 6]
}

function toRecord(row: ReminderRow, now: number): ReminderRecord {
  return {
    id: row.id,
    title: row.title,
    message: row.message,
    dueAt: row.due_at,
    recurrence: row.recurrence,
    daysOfWeek: parseDays(row.days_json),
    enabled: row.enabled === 1,
    lastFiredAt: row.last_fired_at,
    nextDueAt: nextOccurrenceAfter(row, now),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    legacySchedule: row.legacy === 1
  }
}

function localAt(date: Date, hours: number, minutes: number): number {
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
    hours,
    minutes,
    0,
    0
  ).getTime()
}

// Avancer par jours civils conserve l'heure locale aux changements d'heure.
function nextOccurrenceAfter(row: ReminderRow, from: number): number | null {
  if (!row.enabled) return null
  if (row.recurrence === 'none') return row.due_at > from ? row.due_at : null
  const start = new Date(row.due_at)
  const days = row.recurrence === 'weekly' ? [start.getDay()] : parseDays(row.days_json)
  const cursor = new Date(Math.max(row.due_at, from))
  for (let n = 0; n <= 7; n++) {
    const candidate = new Date(
      cursor.getFullYear(),
      cursor.getMonth(),
      cursor.getDate() + n,
      start.getHours(),
      start.getMinutes(),
      start.getSeconds(),
      start.getMilliseconds()
    )
    if (days.includes(candidate.getDay()) && +candidate >= row.due_at && +candidate > from)
      return +candidate
  }
  return null
}

function dueOccurrences(row: ReminderRow, now: number): number[] {
  let after = Math.max(row.last_fired_at ?? 0, row.recurrence === 'none' ? 0 : now - CATCHUP_MS - 1)
  let latest: number | null = null
  for (;;) {
    const next = nextOccurrenceAfter(row, after)
    if (next === null || next > now) break
    latest = after = next
  }
  return latest === null ? [] : [latest]
}

/**
 * Planificateur persistant de rappels : déclenchement à l'échéance exacte,
 * rattrapage après fermeture/reboot, déduplication par occurrence et envoi
 * simultané vers NTFY (serveur/topic configurés) et notification système.
 */
export class ReminderService {
  private timer: ReturnType<typeof setInterval> | null = null
  private timeout: ReturnType<typeof setTimeout> | null = null
  private readonly pending = new Set<Promise<void>>()
  private readonly now: () => number
  private readonly showNotification: (title: string, body: string) => boolean | Promise<boolean>

  constructor(
    private readonly database: NexusDatabase,
    private readonly settings: SettingsService,
    private readonly ntfy: NtfyService,
    options?: {
      now?: () => number
      showNotification?: (title: string, body: string) => boolean | Promise<boolean>
    }
  ) {
    this.now = options?.now ?? Date.now
    this.showNotification =
      options?.showNotification ??
      ((title, body) => {
        if (!Notification.isSupported()) return false
        return new Promise<boolean>((resolve, reject) => {
          const toast = new Notification({ title, body })
          const timer = setTimeout(
            () => reject(new Error('Windows n’a pas confirmé la notification.')),
            8000
          )
          toast.once('show', () => {
            clearTimeout(timer)
            resolve(true)
          })
          toast.once('failed', (_, reason) => {
            clearTimeout(timer)
            reject(new Error(reason))
          })
          toast.show()
        })
      })
  }

  start(): void {
    if (this.timer) return
    this.timer = setInterval(() => void this.tick(), TICK_MS)
    void this.tick()
  }

  async stop(): Promise<void> {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
    if (this.timeout) clearTimeout(this.timeout)
    this.timeout = null
    await Promise.allSettled(this.pending)
  }

  list(): ReminderRecord[] {
    const now = this.now()
    return this.rows()
      .sort((a, b) => a.due_at - b.due_at)
      .map((row) => {
        const record = toRecord(row, now)
        if (row.last_fired_at !== null) {
          record.delivery = Object.fromEntries(
            this.database
              .all<{ channel: string; status: string }>(
                "SELECT channel,status FROM reminder_deliveries WHERE reminder_id=? AND occurrence_at=? AND channel IN ('ntfy','native')",
                row.id,
                row.last_fired_at
              )
              .map((r) => [r.channel, r.status])
          )
        }
        return record
      })
  }

  create(input: ReminderInput): ReminderRecord {
    const now = this.now()
    if (!Number.isFinite(new Date(input.dueAt).getTime()) || input.dueAt <= now) {
      throw new AppError('VALIDATION_ERROR', 'Choisis une date et une heure dans le futur.')
    }
    if (input.recurrence === 'daily' && !input.daysOfWeek.length) {
      throw new AppError('VALIDATION_ERROR', 'Sélectionne au moins un jour.')
    }
    const id = randomUUID()
    this.database.run(
      `INSERT INTO reminders
         (id, title, message, due_at, recurrence, days_json, enabled, legacy, last_fired_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, ?)`,
      id,
      input.title,
      input.message,
      input.dueAt,
      input.recurrence,
      JSON.stringify(input.daysOfWeek),
      input.enabled ? 1 : 0,
      now,
      now
    )
    if (this.timer) this.scheduleNext(now)
    return this.get(id)
  }

  update(id: string, patch: ReminderPatch): ReminderRecord {
    const current = this.getRow(id)
    const now = this.now()
    if (
      (patch.recurrence ?? current.recurrence) === 'daily' &&
      !(patch.daysOfWeek ?? parseDays(current.days_json)).length
    )
      throw new AppError('VALIDATION_ERROR', 'Sélectionne au moins un jour.')
    if (patch.dueAt !== undefined && patch.dueAt <= now) {
      throw new AppError('VALIDATION_ERROR', 'Choisis une date et une heure dans le futur.')
    }
    this.database.run(
      `UPDATE reminders
          SET title = ?, message = ?, due_at = ?, recurrence = ?, days_json = ?,
              enabled = ?, updated_at = ?
        WHERE id = ?`,
      patch.title ?? current.title,
      patch.message ?? current.message,
      patch.dueAt ?? current.due_at,
      patch.recurrence ?? current.recurrence,
      patch.daysOfWeek ? JSON.stringify(patch.daysOfWeek) : current.days_json,
      patch.enabled === undefined ? current.enabled : patch.enabled ? 1 : 0,
      now,
      id
    )
    if (this.timer) this.scheduleNext(now)
    return this.get(id)
  }

  delete(id: string): boolean {
    return this.database.run('DELETE FROM reminders WHERE id = ?', id).changes > 0
  }

  /** Envoie une notification de test par les deux canaux réels. */
  async sendTest(): Promise<{ ntfy: string; native: string }> {
    const config = this.settings.get()
    let ntfyStatus = 'Désactivé'
    if (config.ntfyEnabled && config.ntfyTopic.trim()) {
      try {
        await this.ntfy.publish(
          config.ntfyTopic.trim(),
          'Test rappel NEXUS',
          'Les rappels programmés sont correctement configurés (NTFY + notification Windows).',
          { tags: 'bell', priority: 'default' }
        )
        ntfyStatus = 'Envoyé'
      } catch (error) {
        ntfyStatus = `Échec : ${error instanceof Error ? error.message : String(error)}`
      }
    }
    let nativeStatus: string
    try {
      nativeStatus = (await this.showNotification(
        'Test rappel NEXUS',
        'Notification Windows de test.'
      ))
        ? 'Affichée'
        : 'Indisponible'
    } catch (error) {
      nativeStatus = `Échec : ${error instanceof Error ? error.message : String(error)}`
    }
    return { ntfy: ntfyStatus, native: nativeStatus }
  }

  /** Synchronise l'ancien réglage "notification programmée" vers le nouveau moteur. */
  syncLegacySchedule(): void {
    const config = this.settings.get()
    const existing = this.database.get<ReminderRow>(
      'SELECT * FROM reminders WHERE legacy = 1 ORDER BY created_at ASC LIMIT 1'
    )
    const [hours, minutes] = config.scheduledNotificationTime.split(':').map(Number)
    const now = new Date(this.now())
    const todayAtTime = localAt(now, hours || 0, minutes || 0)
    const daysJson = JSON.stringify(config.scheduledNotificationDays)
    const enabled = config.scheduledNotificationEnabled ? 1 : 0
    const previous = new Date(existing?.due_at ?? todayAtTime)
    const changed =
      !existing ||
      previous.getHours() !== hours ||
      previous.getMinutes() !== minutes ||
      existing.days_json !== daysJson ||
      existing.enabled !== enabled
    const first = new Date(todayAtTime)
    if (first.getTime() < now.getTime()) first.setDate(first.getDate() + 1)
    const dueAt = changed ? +first : existing.due_at

    if (existing) {
      if (
        existing.message !== config.scheduledNotificationMessage ||
        existing.days_json !== daysJson ||
        existing.enabled !== enabled ||
        existing.due_at !== dueAt ||
        existing.title !== 'Rappel NEXUS'
      ) {
        this.database.run(
          `UPDATE reminders
              SET title = 'Rappel NEXUS', due_at = ?, message = ?, days_json = ?, enabled = ?, updated_at = ?
            WHERE id = ?`,
          dueAt,
          config.scheduledNotificationMessage,
          daysJson,
          enabled,
          this.now(),
          existing.id
        )
      }
      return
    }

    if (!config.scheduledNotificationEnabled) return
    this.database.run(
      `INSERT INTO reminders
         (id, title, message, due_at, recurrence, days_json, enabled, legacy, last_fired_at, created_at, updated_at)
       VALUES (?, 'Rappel NEXUS', ?, ?, 'daily', ?, 1, 1, NULL, ?, ?)`,
      randomUUID(),
      config.scheduledNotificationMessage,
      dueAt,
      JSON.stringify(config.scheduledNotificationDays),
      this.now(),
      this.now()
    )
  }

  /** Les réservations SQLite sont synchrones. Une requête réseau ne bloque pas les autres échéances. */
  async tick(): Promise<void> {
    try {
      this.syncLegacySchedule()
      const now = this.now()
      for (const row of this.rows()) {
        for (const occurrenceAt of dueOccurrences(row, now)) {
          const task = this.deliver(row, occurrenceAt, now)
            .catch((error) => log.error('Reminder delivery failed', error))
            .finally(() => this.pending.delete(task))
          this.pending.add(task)
        }
      }
      if (this.timer) this.scheduleNext(now)
      await Promise.all(this.pending)
    } catch (error) {
      log.error('Reminder check failed', error)
    }
  }

  private scheduleNext(now: number): void {
    if (this.timeout) {
      clearTimeout(this.timeout)
      this.timeout = null
    }
    let next = Number.POSITIVE_INFINITY
    for (const row of this.rows()) {
      const candidate = nextOccurrenceAfter(row, now)
      if (candidate !== null && candidate < next) next = candidate
    }
    if (!Number.isFinite(next)) return
    const delay = Math.min(Math.max(next - now, 250), TICK_MS * 4)
    this.timeout = setTimeout(() => {
      void this.tick()
    }, delay)
  }

  private async deliver(row: ReminderRow, occurrenceAt: number, now: number): Promise<void> {
    // Verrou atomique : une seule livraison par (rappel, occurrence), même après reboot.
    const title = row.title
    const message = row.message
    const executionId = randomUUID()
    const reserved = this.database.transaction(() => {
      const lock = this.database.run(
        `INSERT OR IGNORE INTO reminder_deliveries
         (id, reminder_id, occurrence_at, channel, status, error, created_at)
       VALUES (?, ?, ?, 'occurrence', 'locked', NULL, ?)`,
        randomUUID(),
        row.id,
        occurrenceAt,
        now
      )
      if (lock.changes === 0) return false
      this.database.run(
        `INSERT INTO notifications (id, source, severity, title, message, created_at)
       VALUES (?, 'reminder', 'info', ?, ?, ?)`,
        randomUUID(),
        title,
        message,
        now
      )
      this.database.run(
        `INSERT INTO rule_executions (id, kind, status, message, details_json, created_at)
       VALUES (?, 'reminder', 'pending', ?, ?, ?)`,
        executionId,
        `${title} : ${message}`,
        JSON.stringify({ reminderId: row.id, occurrenceAt, deliveredAt: now }),
        now
      )
      this.database.run(
        'UPDATE reminders SET last_fired_at = MAX(COALESCE(last_fired_at, 0), ?), updated_at = ? WHERE id = ?',
        occurrenceAt,
        now,
        row.id
      )

      return true
    })
    if (!reserved) return
    const results = await Promise.all([
      this.deliverChannel(row, occurrenceAt, 'ntfy', now, async () => {
        const config = this.settings.get()
        const topic = config.ntfyTopic.trim()
        if (!config.ntfyEnabled || !topic) return 'disabled'
        await this.ntfy.publish(topic, title, message, { tags: 'bell', priority: 'default' })
        return 'sent'
      }),
      this.deliverChannel(row, occurrenceAt, 'native', now, async () => {
        return (await this.showNotification(title, message)) ? 'sent' : 'unsupported'
      })
    ])
    this.database.run(
      'UPDATE rule_executions SET status = ? WHERE id = ?',
      results.every((r) => r === 'sent' || r === 'disabled') ? 'succeeded' : 'failed',
      executionId
    )
  }

  private async deliverChannel(
    row: ReminderRow,
    occurrenceAt: number,
    channel: 'ntfy' | 'native',
    now: number,
    send: () => Promise<string>
  ): Promise<string> {
    let status = 'failed'
    let error: string | null = null
    try {
      status = await send()
    } catch (cause) {
      error = cause instanceof Error ? cause.message : String(cause)
      log.warn('Reminder delivery failed', { channel, reminderId: row.id, error })
    }
    this.database.run(
      `INSERT INTO reminder_deliveries
         (id, reminder_id, occurrence_at, channel, status, error, created_at)
       SELECT ?, ?, ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM reminders WHERE id = ?)
       ON CONFLICT(reminder_id, occurrence_at, channel) DO UPDATE
         SET status = excluded.status, error = excluded.error, created_at = excluded.created_at`,
      randomUUID(),
      row.id,
      occurrenceAt,
      channel,
      status,
      error,
      now,
      row.id
    )
    return status
  }

  private rows(): ReminderRow[] {
    return this.database.all<ReminderRow>('SELECT * FROM reminders ORDER BY due_at ASC')
  }

  private getRow(id: string): ReminderRow {
    const row = this.database.get<ReminderRow>('SELECT * FROM reminders WHERE id = ?', id)
    if (!row) throw new AppError('NOT_FOUND', 'Rappel introuvable.')
    return row
  }

  private get(id: string): ReminderRecord {
    return toRecord(this.getRow(id), this.now())
  }
}

export const REMINDER_CATCHUP_MS = CATCHUP_MS
export const REMINDER_DAY_MS = DAY_MS
