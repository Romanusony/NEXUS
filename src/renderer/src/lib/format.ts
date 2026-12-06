export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return '0 o'
  }

  const units = ['o', 'Ko', 'Mo', 'Go', 'To']
  const exponent = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1)
  const value = bytes / 1024 ** exponent
  return `${value.toFixed(value >= 100 || exponent === 0 ? 0 : 1)} ${units[exponent]}`
}

export function formatUptime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) {
    return '—'
  }

  const total = Math.floor(seconds)
  const days = Math.floor(total / 86400)
  const hours = Math.floor((total % 86400) / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const secs = total % 60

  if (days > 0) return `${days} j ${hours} h`
  if (hours > 0) return `${hours} h ${minutes} min`
  if (minutes > 0) return `${minutes} min ${secs} s`
  return `${secs} s`
}

export function formatTime(timestamp: number): string {
  return new Intl.DateTimeFormat('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  }).format(timestamp)
}

export function formatDateTime(timestamp: number): string {
  return new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  }).format(timestamp)
}

export function formatRelativeTime(timestamp: number): string {
  const deltaSeconds = Math.round((Date.now() - timestamp) / 1000)
  if (deltaSeconds < 60) {
    return "à l'instant"
  }
  const minutes = Math.round(deltaSeconds / 60)
  if (minutes < 60) {
    return `il y a ${minutes} min`
  }
  const hours = Math.round(minutes / 60)
  if (hours < 24) {
    return `il y a ${hours} h`
  }
  const days = Math.round(hours / 24)
  return `il y a ${days} j`
}

export function formatDate(timestamp: number): string {
  return new Intl.DateTimeFormat('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  }).format(timestamp)
}

export function formatPercent(value: number): string {
  if (!Number.isFinite(value)) {
    return '—'
  }
  return `${value.toFixed(value >= 10 ? 0 : 1)} %`
}
