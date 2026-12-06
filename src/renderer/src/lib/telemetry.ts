import type { CommandDefinition, MetricDefinition } from '@shared/schemas/project-type'
import { deviceCapabilitiesSchema } from '@shared/schemas/mqtt'
import type { DeviceRecord } from '@shared/types/project'

export const METRIC_LABELS: Record<string, string> = {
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

export const METRIC_UNITS: Record<string, string> = {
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

export interface DeviceMetricValue {
  key: string
  label: string
  unit: string
  precision: number
  value: number | null
}

export function telemetryValues(device: DeviceRecord): Record<string, number> {
  const telemetry = device.lastState?.telemetry
  if (!telemetry || typeof telemetry !== 'object' || Array.isArray(telemetry)) return {}
  return Object.fromEntries(
    Object.entries(telemetry).filter(
      (entry): entry is [string, number] => typeof entry[1] === 'number' && Number.isFinite(entry[1])
    )
  )
}

export function deviceCapabilities(device: DeviceRecord) {
  const parsed = deviceCapabilitiesSchema.safeParse(device.lastState?.capabilities)
  return parsed.success ? parsed.data : null
}

export function deviceMetrics(
  device: DeviceRecord,
  fallback: MetricDefinition[] = []
): MetricDefinition[] {
  const capabilities = deviceCapabilities(device)
  return capabilities ? capabilities.metrics ?? [] : fallback
}

export function deviceCommands(
  device: DeviceRecord,
  fallback: CommandDefinition[] = []
): CommandDefinition[] {
  const capabilities = deviceCapabilities(device)
  return capabilities ? capabilities.commands ?? [] : fallback
}

export function deviceWidgets(device: DeviceRecord, fallback: string[] = []): string[] {
  const capabilities = deviceCapabilities(device)
  return capabilities ? capabilities.widgets ?? [] : fallback
}

export function metricLabel(key: string, definition?: MetricDefinition): string {
  return definition?.label ?? METRIC_LABELS[key] ?? key.replaceAll('_', ' ')
}

export function metricUnit(key: string, definition?: MetricDefinition): string {
  return definition?.unit ?? METRIC_UNITS[key] ?? ''
}

export function metricPrecision(key: string, definition?: MetricDefinition): number {
  return definition?.precision ?? (key === 'temperature' || key === 'humidity' ? 1 : 0)
}

export function deviceMetricValues(
  device: DeviceRecord,
  fallback: MetricDefinition[] = []
): DeviceMetricValue[] {
  const values = telemetryValues(device)
  const metrics = deviceMetrics(device, fallback)
  const keys = [
    ...metrics.map((metric) => metric.key),
    ...Object.keys(values).filter((key) => !metrics.some((metric) => metric.key === key))
  ]
  return keys.map((key) => {
    const definition = metrics.find((metric) => metric.key === key)
    return {
      key,
      label: metricLabel(key, definition),
      unit: metricUnit(key, definition),
      precision: metricPrecision(key, definition),
      value: values[key] ?? null
    }
  })
}
