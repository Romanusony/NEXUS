import { useLocal } from '../lib/studio'
import { Cpu, Pencil, Settings2, Trash2 } from 'lucide-react'
import type { DeviceRecord } from '@shared/types/project'
import { DEVICE_STATUS_KEYS, DEVICE_STATUS_TONES } from '../lib/device-status'
import { formatRelativeTime } from '../lib/format'
import { deviceMetricValues } from '../lib/telemetry'
import { Badge } from './ui'
import { useI18n } from '../hooks/use-i18n'

export function DeviceList({
  devices,
  showProject = false,
  onOpen,
  onEdit,
  onDelete
}: {
  devices: DeviceRecord[]
  showProject?: boolean
  onOpen?: (device: DeviceRecord) => void
  onEdit: (device: DeviceRecord) => void
  onDelete: (device: DeviceRecord) => void
}): React.JSX.Element {
  const [icons] = useLocal<Record<string, string>>('deviceIcons', {})
  const { t } = useI18n()
  return (
    <ul className="divide-y divide-border">
      {devices.map((device) => {
        const metrics = deviceMetricValues(device)
          .filter((metric) => metric.value !== null)
          .sort((a, b) => Number(b.key === 'temperature') - Number(a.key === 'temperature'))
          .slice(0, 4)
        return (
          <li
            key={device.id}
            className="flex flex-wrap items-center gap-4 px-5 py-3.5 transition-colors hover:bg-raised/40"
          >
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-raised text-accent">
              {icons[device.id] || <Cpu size={17} strokeWidth={1.8} />}
            </span>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="truncate text-sm font-medium">{device.name}</p>
                <Badge tone={DEVICE_STATUS_TONES[device.status]}>
                  {t(DEVICE_STATUS_KEYS[device.status])}
                </Badge>
                <Badge tone="neutral">{device.transport === 'mqtt' ? 'MQTT' : 'Série'}</Badge>
              </div>
              <p className="mt-0.5 truncate font-mono text-[11px] text-muted">
                {device.mqttClientId}
                {device.mac ? ` · ${device.mac}` : ''}
                {device.firmware ? ` · FW ${device.firmware}` : ''}
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {metrics.length > 0 ? (
                  metrics.map((metric) => (
                    <span
                      key={metric.key}
                      className={`inline-flex items-center gap-1 rounded-md bg-raised px-2 py-1 text-xs tabular-nums ${metric.key === 'temperature' ? 'font-medium text-text' : 'text-muted'}`}
                      title={metric.label}
                    >
                      {metric.key === 'temperature' ? <span aria-hidden="true">🌡</span> : null}
                      <span>{metric.label}:</span>
                      <span>
                        {metric.value?.toFixed(metric.precision)}
                        {metric.unit ? ` ${metric.unit}` : ''}
                      </span>
                    </span>
                  ))
                ) : (
                  <span className="text-[11px] text-muted">{t('device.noMetrics')}</span>
                )}
              </div>
            </div>

            <div className="hidden min-w-44 text-right text-[11px] leading-relaxed text-muted sm:block">
              {showProject ? (
                <p className="truncate">
                  {t('device.projectLabel')} : {device.projectName ?? t('device.notLinked')}
                </p>
              ) : null}
              <p className="truncate">
                {device.ip ?? t('device.ipUnknown')}
                {device.model ? ` · ${device.model}` : ''}
              </p>
              <p>
                {device.lastSeenAt
                  ? t('device.seenAgo').replace('{when}', formatRelativeTime(device.lastSeenAt))
                  : t('device.noConnection')}
              </p>
            </div>

            <div className="flex items-center gap-1">
              {onOpen ? (
                <button
                  type="button"
                  aria-label={`Gérer ${device.name}`}
                  title={t('device.manage')}
                  onClick={() => onOpen(device)}
                  className="rounded-lg p-2 text-muted transition-colors hover:bg-accent-soft hover:text-accent"
                >
                  <Settings2 size={15} />
                </button>
              ) : null}
              <button
                type="button"
                aria-label={`${t('common.edit')} ${device.name}`}
                onClick={() => onEdit(device)}
                className="rounded-lg p-2 text-muted transition-colors hover:bg-raised hover:text-text"
              >
                <Pencil size={15} />
              </button>
              <button
                type="button"
                aria-label={`${t('common.delete')} ${device.name}`}
                onClick={() => onDelete(device)}
                className="rounded-lg p-2 text-muted transition-colors hover:bg-danger/10 hover:text-danger"
              >
                <Trash2 size={15} />
              </button>
            </div>
          </li>
        )
      })}
    </ul>
  )
}
