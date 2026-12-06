import { Cpu, Pencil, Settings2, Trash2 } from 'lucide-react'
import type { DeviceRecord } from '@shared/types/project'
import { DEVICE_STATUS_LABELS, DEVICE_STATUS_TONES } from '../lib/device-status'
import { formatRelativeTime } from '../lib/format'
import { Badge } from './ui'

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
  return (
    <ul className="divide-y divide-border">
      {devices.map((device) => (
        <li
          key={device.id}
          className="flex flex-wrap items-center gap-4 px-5 py-3.5 transition-colors hover:bg-raised/40"
        >
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-raised text-accent">
            <Cpu size={17} strokeWidth={1.8} />
          </span>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="truncate text-sm font-medium">{device.name}</p>
              <Badge tone={DEVICE_STATUS_TONES[device.status]}>
                {DEVICE_STATUS_LABELS[device.status]}
              </Badge>
            </div>
            <p className="mt-0.5 truncate font-mono text-[11px] text-muted">
              {device.mqttClientId}
            </p>
          </div>

          <div className="hidden min-w-44 text-right text-[11px] leading-relaxed text-muted sm:block">
            {showProject ? (
              <p className="truncate">Projet : {device.projectName ?? 'Non associé'}</p>
            ) : null}
            <p className="truncate">
              {device.ip ?? 'IP inconnue'}
              {device.model ? ` · ${device.model}` : ''}
            </p>
            <p>
              {device.lastSeenAt
                ? `Vu ${formatRelativeTime(device.lastSeenAt)}`
                : 'Aucune connexion enregistrée'}
            </p>
          </div>

          <div className="flex items-center gap-1">
            {onOpen ? (
              <button
                type="button"
                aria-label={`Gérer ${device.name}`}
                title="Gérer l’appareil"
                onClick={() => onOpen(device)}
                className="rounded-lg p-2 text-muted transition-colors hover:bg-accent-soft hover:text-accent"
              >
                <Settings2 size={15} />
              </button>
            ) : null}
            <button
              type="button"
              aria-label={`Modifier ${device.name}`}
              onClick={() => onEdit(device)}
              className="rounded-lg p-2 text-muted transition-colors hover:bg-raised hover:text-text"
            >
              <Pencil size={15} />
            </button>
            <button
              type="button"
              aria-label={`Supprimer ${device.name}`}
              onClick={() => onDelete(device)}
              className="rounded-lg p-2 text-muted transition-colors hover:bg-danger/10 hover:text-danger"
            >
              <Trash2 size={15} />
            </button>
          </div>
        </li>
      ))}
    </ul>
  )
}
