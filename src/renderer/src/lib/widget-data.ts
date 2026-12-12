import type {
  DashboardWidgetConfig,
  WidgetAccent,
  WidgetInternalKey
} from '@shared/schemas/dashboard'
import type { DiagnosticsInfo } from '@shared/types/ipc'
import type { DeviceRecord } from '@shared/types/project'
import {
  deviceMetrics,
  metricLabel,
  metricPrecision,
  metricUnit,
  telemetryValues
} from './telemetry'

export type WidgetTone = 'accent' | 'success' | 'warning' | 'danger'

export const MQTT_STATUS_KEYS: Record<string, string> = {
  'not-configured': 'settings.mqtt.notConfigured',
  disconnected: 'settings.mqtt.disconnected',
  connecting: 'settings.mqtt.connecting',
  connected: 'settings.mqtt.connected',
  reconnecting: 'settings.mqtt.reconnecting',
  error: 'status.error'
}

// Back-compat (prefer MQTT_STATUS_KEYS + t() in UI)
export const MQTT_STATUS_LABELS: Record<string, string> = {
  'not-configured': 'Non configuré',
  disconnected: 'Déconnecté',
  connecting: 'Connexion…',
  connected: 'Connecté',
  reconnecting: 'Reconnexion…',
  error: 'Erreur'
}

export const INTERNAL_VALUE_OPTIONS: Array<{
  key: WidgetInternalKey
  labelKey: string
  label: string
  unit: string
  precision: number
}> = [
  { key: 'devices-total', labelKey: 'widget.internal.devicesTotal', label: 'Devices detected', unit: '', precision: 0 },
  { key: 'devices-online', labelKey: 'widget.internal.devicesOnline', label: 'Devices online', unit: '', precision: 0 },
  { key: 'mqtt-status', labelKey: 'widget.internal.mqttStatus', label: 'MQTT broker status', unit: '', precision: 0 },
  { key: 'mqtt-received', labelKey: 'widget.internal.mqttReceived', label: 'MQTT messages received', unit: '', precision: 0 }
]

const METRIC_LABEL_KEYS: Record<string, string> = {
  temperature: 'telemetry.metrics.temperature',
  humidity: 'telemetry.metrics.humidity',
  pressure: 'telemetry.metrics.pressure',
  luminosity: 'telemetry.metrics.luminosity',
  soil_moisture: 'telemetry.metrics.soil_moisture',
  battery: 'telemetry.metrics.battery'
}
export const FALLBACK_METRIC_KEYS = [
  'temperature',
  'humidity',
  'pressure',
  'luminosity',
  'soil_moisture',
  'battery'
] as const

export interface ResolvedWidgetMetric {
  value: number | null
  text: string
  numeric: boolean
  deviceName: string
  deviceNameKey?: string
  label: string
  labelKey?: string
  unit: string
  precision: number
  tone: WidgetTone
}

export function formatMetricValue(value: number, precision: number): string {
  return value.toFixed(precision)
}

export function accentTone(accent?: WidgetAccent): WidgetTone {
  return accent === 'success' || accent === 'warning' || accent === 'danger' ? accent : 'accent'
}

export function thresholdTone(value: number | null, config: DashboardWidgetConfig): WidgetTone {
  const fallback = accentTone(config.accent)
  if (value === null) return fallback

  const below = config.direction === 'below'
  if (config.danger !== undefined && (below ? value <= config.danger : value >= config.danger)) {
    return 'danger'
  }
  if (config.warning !== undefined && (below ? value <= config.warning : value >= config.warning)) {
    return 'warning'
  }
  return fallback
}

function internalRaw(
  key: WidgetInternalKey,
  devices: DeviceRecord[],
  diagnostics: DiagnosticsInfo | null
): number | string | null {
  switch (key) {
    case 'devices-total':
      return devices.length
    case 'devices-online':
      return devices.filter((device) => device.status === 'online').length
    case 'mqtt-status':
      return diagnostics ? (MQTT_STATUS_LABELS[diagnostics.mqttStatus] ?? diagnostics.mqttStatus) : null
    case 'mqtt-received':
      return diagnostics?.mqtt.receivedMessages ?? null
  }
}

export function resolveWidgetMetric(
  config: DashboardWidgetConfig,
  devices: DeviceRecord[],
  diagnostics: DiagnosticsInfo | null
): ResolvedWidgetMetric {
  const source = config.source ?? 'device'

  if (source === 'internal') {
    const option =
      INTERNAL_VALUE_OPTIONS.find((entry) => entry.key === config.internalKey) ??
      INTERNAL_VALUE_OPTIONS[0]
    const raw = internalRaw(option.key, devices, diagnostics)
    const numeric = typeof raw === 'number'
    const value = numeric ? raw : null
    const precision = config.precision ?? option.precision
    const tone = thresholdTone(value, config)
    return {
      value,
      text: value === null ? (raw === null ? '--' : String(raw)) : formatMetricValue(value, precision),
      numeric,
      deviceName: 'NEXUS',
      label: config.title?.trim() || option.label,
      labelKey: config.title?.trim() ? undefined : option.labelKey,
      unit: config.unit ?? option.unit,
      precision,
      tone
    }
  }

  const device = devices.find((entry) => entry.id === config.deviceId)
  const values = device ? telemetryValues(device) : {}
  const key = config.metricKey ?? ''
  const raw = key ? values[key] : undefined
  const value = typeof raw === 'number' && Number.isFinite(raw) ? raw : null
  const definition = device
    ? deviceMetrics(device).find((metric) => metric.key === key)
    : undefined
  const precision = config.precision ?? metricPrecision(key, definition)
  const tone = thresholdTone(value, config)

  return {
    value,
    text: value === null ? '--' : formatMetricValue(value, precision),
    numeric: value !== null,
    deviceName: device?.name ?? 'Aucun appareil sélectionné',
    label: config.title?.trim() || (key ? metricLabel(key, definition) : 'Mesure'),
    unit: config.unit ?? metricUnit(key, definition),
    precision,
    tone
  }
}

export function widgetMetricOptions(device: DeviceRecord | undefined): Array<{
  key: string
  label: string
  labelKey?: string
  unit: string
  precision: number
}> {
  if (!device) {
    return FALLBACK_METRIC_KEYS.map((key) => ({
      key,
      label: metricLabel(key),
      labelKey: METRIC_LABEL_KEYS[key],
      unit: metricUnit(key),
      precision: metricPrecision(key)
    }))
  }

  const values = telemetryValues(device)
  const metrics = deviceMetrics(device)
  const keys = [
    ...metrics.map((metric) => metric.key),
    ...Object.keys(values).filter((key) => !metrics.some((metric) => metric.key === key))
  ]

  if (keys.length === 0) {
    return FALLBACK_METRIC_KEYS.map((key) => ({
      key,
      label: metricLabel(key),
      labelKey: METRIC_LABEL_KEYS[key],
      unit: metricUnit(key),
      precision: metricPrecision(key)
    }))
  }

  return keys.map((key) => {
    const definition = metrics.find((metric) => metric.key === key)
    return {
      key,
      label: metricLabel(key, definition),
      labelKey: definition ? undefined : METRIC_LABEL_KEYS[key],
      unit: metricUnit(key, definition),
      precision: metricPrecision(key, definition)
    }
  })
}

/**
 * N'accepte que des images http(s) sans identifiants. Le rendu ne peut donc
 * jamais exécuter de JavaScript ni ouvrir un fichier local.
 */
export function safeImageUrl(value: string | undefined): string | null {
  if (!value) return null
  try {
    const url = new URL(value)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
    if (!url.hostname || url.username || url.password) return null
    return url.toString()
  } catch {
    return null
  }
}
