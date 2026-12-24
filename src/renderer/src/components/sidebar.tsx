import { NavLink } from 'react-router-dom'
import {
  Activity,
  Bluetooth,
  Cable,
  CloudSun,
  Plane,
  Bike,
  ChartSpline,
  House,
  Smartphone,
  Library,
  Workflow,
  HardDrive,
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
import { useSettingsStore } from '../store/settings-store'
import { useAppInfo } from '../hooks/use-app-info'
import { t } from '../i18n'

const navigation: Array<{ to: string; key: string; icon: LucideIcon; end?: boolean }> = [
  { to: '/', key: 'nav.dashboard', icon: Gauge, end: true },
  { to: '/projects', key: 'nav.projects', icon: Boxes },
  { to: '/devices', key: 'nav.devices', icon: Cpu },
  { to: '/usb', key: 'Série & GPIO', icon: Cable },
  { to: '/sensors', key: 'Capteurs & réseau', icon: ChartSpline },
  { to: '/weather', key: 'NEXUS Weather', icon: CloudSun },
  { to: '/drone', key: 'NEXUS Drone', icon: Plane },
  { to: '/bmx', key: 'BMX Race', icon: Bike },
  { to: '/rules', key: 'Automatisations', icon: Workflow },
  { to: '/home', key: 'Plan de maison', icon: House },
  { to: '/remote', key: 'NEXUS Remote', icon: Smartphone },
  { to: '/parts', key: 'Composants', icon: Library },
  { to: '/flash', key: 'Flash ESP32', icon: HardDrive },
  { to: '/firmware', key: 'nav.firmware', icon: Code2 },
  { to: '/wled', key: 'nav.wled', icon: Lightbulb },
  { to: '/govee', key: 'nav.govee', icon: Bluetooth },
  { to: '/diagnostics', key: 'nav.diagnostics', icon: Activity },
  { to: '/settings', key: 'nav.settings', icon: SettingsIcon }
]

export function Sidebar({
  mqttStatus
}: {
  mqttStatus: DiagnosticsInfo['mqttStatus'] | undefined
}): React.JSX.Element {
  const language = useSettingsStore((state) => state.settings?.language ?? 'fr')
  const { info } = useAppInfo()
  const mqttLabel =
    mqttStatus === 'connected'
      ? t(language, 'sidebar.connected')
      : mqttStatus === 'connecting'
        ? t(language, 'sidebar.connecting')
        : mqttStatus === 'error'
          ? t(language, 'sidebar.error')
          : mqttStatus === 'disconnected'
            ? t(language, 'sidebar.disconnected')
            : t(language, 'sidebar.notConfigured')

  const mqttTone =
    mqttStatus === 'connected' ? 'success' : mqttStatus === 'error' ? 'danger' : 'neutral'

  return (
    <aside
      style={{ resize: 'horizontal', minWidth: 188, maxWidth: 340 }}
      className="flex w-52 shrink-0 flex-col overflow-y-auto border-r border-border bg-surface sm:w-60"
    >
      <div className="drag-region flex items-center gap-3 px-4 py-5">
        <img src={logoUrl} alt="NEXUS" className="size-9 rounded-lg" />
        <div className="min-w-0">
          <p className="text-sm font-semibold tracking-[0.14em]">NEXUS</p>
          <p className="truncate text-[11px] text-muted">VERSION D’ESSAI</p>
        </div>
      </div>

      <nav className="flex flex-1 flex-col gap-1 px-2.5 py-2">
        {navigation.map(({ to, key, icon: Icon, end }) => (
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
            {t(language, key)}
          </NavLink>
        ))}
      </nav>

      <div className="m-2.5 rounded-xl border border-border bg-raised/60 p-3">
        <div className="flex items-center gap-2 text-xs font-medium">
          <RadioTower size={14} strokeWidth={1.8} className="text-accent" />
          {t(language, 'sidebar.broker')}
        </div>
        <div className="mt-2">
          <Badge tone={mqttTone}>{mqttLabel}</Badge>
        </div>
        <p className="mt-2 text-[11px] leading-relaxed text-muted">
          {t(language, 'sidebar.secure')}
        </p>
      </div>

      <p className="px-4 pb-3 text-[10px] tracking-wide text-muted uppercase">
        v{info?.version ?? '1.6.0-preview.1'}
      </p>
    </aside>
  )
}
