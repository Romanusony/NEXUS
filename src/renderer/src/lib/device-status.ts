import type { DeviceStatus } from '@shared/types/project'

export const DEVICE_STATUS_KEYS: Record<DeviceStatus, string> = {
  unknown: 'status.unknown',
  online: 'status.online',
  stale: 'status.stale',
  offline: 'status.offline',
  error: 'status.error'
}

// Back-compat French labels (prefer DEVICE_STATUS_KEYS + t() in UI)
export const DEVICE_STATUS_LABELS: Record<DeviceStatus, string> = {
  unknown: 'Inconnu',
  online: 'En ligne',
  stale: 'Silencieux',
  offline: 'Hors ligne',
  error: 'Erreur'
}

export const DEVICE_STATUS_TONES: Record<
  DeviceStatus,
  'neutral' | 'success' | 'warning' | 'danger'
> = {
  unknown: 'neutral',
  online: 'success',
  stale: 'warning',
  offline: 'neutral',
  error: 'danger'
}
