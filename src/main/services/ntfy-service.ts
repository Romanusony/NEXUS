import type { AlertNotification, AlertOperator } from '@shared/types/alert'
import { AppError } from '../core/errors'
import { log } from '../core/logger'
import type { DeviceRepository } from '../repositories/device-repository'
import type { SettingsService } from './settings-service'

const METRIC_LABELS: Record<string, string> = {
  temperature: 'Température',
  humidity: 'Humidité',
  pressure: 'Pression',
  luminosity: 'Luminosité',
  soil_moisture: 'Humidité du sol',
  voltage: 'Tension',
  current: 'Courant',
  power: 'Puissance',
  battery: 'Batterie',
  rssi: 'Signal Wi-Fi',
  co2: 'CO₂'
}

const METRIC_UNITS: Record<string, string> = {
  temperature: '°C',
  humidity: '%',
  pressure: 'hPa',
  luminosity: 'lx',
  soil_moisture: '%',
  voltage: 'V',
  current: 'A',
  power: 'W',
  battery: '%',
  rssi: 'dBm',
  co2: 'ppm'
}

const OPERATOR_SYMBOLS: Record<AlertOperator, string> = {
  gt: '>',
  gte: '>=',
  lt: '<',
  lte: '<='
}

const numberFormat = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 })
const dateFormat = new Intl.DateTimeFormat('fr-FR', {
  dateStyle: 'short',
  timeStyle: 'medium'
})

function header(value: string, fallback: string): string {
  const cleaned = value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x20-\x7E]/g, '')
    .trim()
    .slice(0, 120)
  return cleaned.length > 0 ? cleaned : fallback
}

function metricText(event: AlertNotification['event']): string {
  const label = METRIC_LABELS[event.metricKey] ?? event.metricKey.replaceAll('_', ' ')
  const unit = METRIC_UNITS[event.metricKey] ?? ''
  const suffix = unit ? ` ${unit}` : ''
  return `${label} ${OPERATOR_SYMBOLS[event.operator]} ${numberFormat.format(event.threshold)}${suffix}`
}

/**
 * Envoie les alertes NEXUS vers un téléphone via un serveur NTFY.
 *
 * NTFY est optionnel : si `ntfyEnabled` est faux ou si aucun topic n'est
 * configuré, aucun appel réseau n'est effectué. Seuls les déclenchements
 * (front montant) sont envoyés pour éviter le spam ; la résolution reste
 * visible dans NEXUS.
 */
export class NtfyService {
  constructor(
    private readonly settings: SettingsService,
    private readonly devices: DeviceRepository
  ) {}

  async notify(notification: AlertNotification): Promise<void> {
    if (notification.type !== 'triggered') return

    const config = this.settings.get()
    if (!config.ntfyEnabled) return
    const topic = config.ntfyTopic.trim()
    if (!topic) return

    const event = notification.event
    const device = this.devices.get(event.deviceId)
    const deviceName = device?.name ?? 'Appareil NEXUS'
    const unit = METRIC_UNITS[event.metricKey] ?? ''
    const suffix = unit ? ` ${unit}` : ''
    const body = [
      `${deviceName} : ${metricText(event)}`,
      `Valeur mesurée : ${numberFormat.format(event.value)}${suffix}`,
      `Le ${dateFormat.format(event.triggeredAt)}`
    ].join('\n')

    try {
      await this.publish(topic, `Alerte NEXUS - ${deviceName}`, body)
    } catch (error) {
      log.warn('Unable to send NTFY alert', { deviceId: event.deviceId, error })
    }
  }

  async sendTest(): Promise<{ ok: boolean }> {
    const config = this.settings.get()
    const topic = config.ntfyTopic.trim()
    if (!topic) {
      throw new AppError('VALIDATION_ERROR', 'Renseigne et enregistre un topic NTFY.')
    }

    try {
      await this.publish(
        topic,
        'Test NEXUS',
        'Les notifications NTFY sont correctement configurées. Les alertes de seuil seront envoyées sur ce téléphone.'
      )
    } catch (error) {
      throw new AppError(
        'INTERNAL_ERROR',
        `Échec de l’envoi NTFY : ${error instanceof Error ? error.message : String(error)}`
      )
    }
    return { ok: true }
  }

  async publish(
    topic: string,
    title: string,
    body: string,
    options?: { tags?: string; priority?: string }
  ): Promise<void> {
    const config = this.settings.get()
    const url = new URL(config.ntfyServer)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      throw new Error('adresse NTFY invalide')
    }
    const prefix = url.pathname.replace(/\/+$/, '')
    url.pathname = options ? `${prefix}/` : `${prefix}/${topic}`
    url.search = ''
    url.hash = ''
    url.username = ''
    url.password = ''

    const response = await fetch(url, {
      method: 'POST',
      headers: options
        ? { 'Content-Type': 'application/json' }
        : {
            Title: header(title, 'Rappel NEXUS'),
            Priority: 'high',
            Tags: 'warning',
            'Content-Type': 'text/plain; charset=utf-8'
          },
      body: options
        ? JSON.stringify({
            topic,
            title,
            message: body,
            tags: [options.tags ?? 'bell'],
            priority: 3
          })
        : body,
      signal: AbortSignal.timeout(8000)
    })

    if (!response.ok) {
      const detail = await response.text().catch(() => '')
      throw new Error(`HTTP ${response.status}${detail ? ` — ${detail.slice(0, 120)}` : ''}`)
    }
    if (options) {
      const ack = (await response.json()) as { topic?: string; id?: string; event?: string }
      if (!ack.id || ack.event !== 'message' || ack.topic !== topic)
        throw new Error('Envoi non confirmé par ntfy.')
    }
  }
}
