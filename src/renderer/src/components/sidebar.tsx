import { NavLink } from 'react-router-dom'
import {
  Activity,
  Boxes,
  Cpu,
  Code2,
  Gauge,
  Lightbulb,
  RadioTower,
  Settings as SettingsIcon,
  type LucideIcon
} from 'lucide-react'
import logoUrl from '@assets/branding/app-icon/nexus-icone.svg'
import type { DiagnosticsInfo } from '@shared/types/ipc'
import { Badge } from './ui'

const navigation: Array<{ to: string; label: string; icon: LucideIcon; end?: boolean }> = [
  { to: '/', label: 'Tableau de bord', icon: Gauge, end: true },
  { to: '/projects', label: 'Projets', icon: Boxes },
  { to: '/devices', label: 'Appareils', icon: Cpu },
  { to: '/firmware', label: 'Configuration ESP', icon: Code2 },
  { to: '/wled', label: 'WLED', icon: Lightbulb },
  { to: '/diagnostics', label: 'Diagnostics', icon: Activity },
  { to: '/settings', label: 'Paramètres', icon: SettingsIcon }
]

export function Sidebar({
  mqttStatus
}: {
  mqttStatus: DiagnosticsInfo['mqttStatus'] | undefined
}): React.JSX.Element {
  const mqttLabel =
    mqttStatus === 'connected'
      ? 'Connecté'
      : mqttStatus === 'connecting'
        ? 'Connexion…'
        : mqttStatus === 'error'
          ? 'Erreur'
          : mqttStatus === 'disconnected'
            ? 'Déconnecté'
            : 'Non configuré'

  const mqttTone =
    mqttStatus === 'connected' ? 'success' : mqttStatus === 'error' ? 'danger' : 'neutral'

  return (
    <aside className="flex w-60 shrink-0 flex-col border-r border-border bg-surface">
      <div className="flex items-center gap-3 px-4 py-5">
        <img src={logoUrl} alt="NEXUS" className="size-9 rounded-lg" />
        <div className="min-w-0">
          <p className="text-sm font-semibold tracking-[0.14em]">NEXUS</p>
          <p className="truncate text-[11px] text-muted">Personal Electronics Control Center</p>
        </div>
      </div>

      <nav className="flex flex-1 flex-col gap-1 px-2.5 py-2">
        {navigation.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `group flex items-center gap-3 rounded-lg px-3 py-2 text-[13px] transition-colors ${
                isActive
                  ? 'bg-accent-soft font-semibold text-accent'
                  : 'text-muted hover:bg-raised hover:text-text'
              }`
            }
          >
            <Icon size={17} strokeWidth={1.8} />
            {label}
          </NavLink>
        ))}
      </nav>

      <div className="m-2.5 rounded-xl border border-border bg-raised/60 p-3">
        <div className="flex items-center gap-2 text-xs font-medium">
          <RadioTower size={14} strokeWidth={1.8} className="text-accent" />
          Broker MQTT
        </div>
        <div className="mt-2">
          <Badge tone={mqttTone}>{mqttLabel}</Badge>
        </div>
        <p className="mt-2 text-[11px] leading-relaxed text-muted">
          Connexion locale sécurisée. Aucune donnée envoyée sur Internet.
        </p>
      </div>

      <p className="px-4 pb-3 text-[10px] tracking-wide text-muted uppercase">
        Version 0.1.0
      </p>
    </aside>
  )
}
