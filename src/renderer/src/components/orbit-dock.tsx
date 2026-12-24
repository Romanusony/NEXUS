import { useEffect, useRef, useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import {
  Activity,
  ArrowLeftRight,
  Bike,
  Bluetooth,
  Boxes,
  Cable,
  ChartSpline,
  CloudSun,
  Code2,
  Cpu,
  Gauge,
  HardDrive,
  House,
  Layers,
  LayoutDashboard,
  Library,
  Lightbulb,
  Plane,
  Settings,
  Smartphone,
  Workflow,
  Wrench,
  X,
  type LucideIcon
} from 'lucide-react'
import logo from '@assets/branding/logo/nexus-symbole.svg'
import type { DiagnosticsInfo } from '@shared/types/ipc'
import { t } from '../i18n'
import { useAppInfo } from '../hooks/use-app-info'
import { useSettingsStore } from '../store/settings-store'

type Destination = [path: string, label: string, icon: LucideIcon]
interface Section {
  name: string
  icon: LucideIcon
  links: Destination[]
}
const sections: Section[] = [
  {
    name: 'Tableaux',
    icon: LayoutDashboard,
    links: [
      ['/', 'nav.dashboard', Gauge],
      ['/projects', 'nav.projects', Boxes]
    ]
  },
  {
    name: 'Équipements',
    icon: Cpu,
    links: [
      ['/devices', 'nav.devices', Cpu],
      ['/sensors', 'Capteurs & réseau', ChartSpline],
      ['/govee', 'nav.govee', Bluetooth],
      ['/wled', 'nav.wled', Lightbulb]
    ]
  },
  {
    name: 'Atelier',
    icon: Wrench,
    links: [
      ['/usb', 'Série & GPIO', Cable],
      ['/parts', 'Composants', Library],
      ['/firmware', 'nav.firmware', Code2],
      ['/flash', 'Flash ESP32', HardDrive],
      ['/rules', 'Automatisations', Workflow]
    ]
  },
  {
    name: 'Espaces',
    icon: Layers,
    links: [
      ['/home', 'Plan de maison', House],
      ['/weather', 'NEXUS Weather', CloudSun],
      ['/drone', 'NEXUS Drone', Plane],
      ['/bmx', 'BMX Race', Bike]
    ]
  },
  {
    name: 'Système',
    icon: Settings,
    links: [
      ['/settings', 'nav.settings', Settings],
      ['/diagnostics', 'nav.diagnostics', Activity],
      ['/remote', 'NEXUS Remote', Smartphone]
    ]
  }
]

export function OrbitHeader({ status }: { status: DiagnosticsInfo['mqttStatus'] | undefined }) {
  const { info } = useAppInfo()
  const label =
    status === 'not-configured'
      ? t('fr', 'sidebar.notConfigured')
      : status === 'reconnecting'
        ? 'Reconnexion…'
        : status
          ? t('fr', 'sidebar.' + status)
          : 'Vérification…'
  return (
    <header className="orbit-header drag-region">
      <img src={logo} alt="" />
      <strong>NEXUS</strong>
      <span className="orbit-version">VERSION D’ESSAI · {info?.version ?? '…'}</span>
      <span className="orbit-status" data-status={status}>
        MQTT · {label}
      </span>
    </header>
  )
}

const orderKey = 'nexus.orbite.ordre-inverse'

export function OrbitDock() {
  const { pathname } = useLocation()
  const [open, setOpen] = useState<Section | null>(null)
  const [reversed, setReversed] = useState(() => localStorage.getItem(orderKey) === '1')
  const [savingTheme, setSavingTheme] = useState(false)
  const theme = useSettingsStore((s) => s.settings?.theme)
  const update = useSettingsStore((s) => s.update)
  const error = useSettingsStore((s) => s.error)
  const root = useRef<HTMLElement>(null)
  const trigger = useRef<HTMLButtonElement | null>(null)
  const panel = useRef<HTMLElement>(null)
  function close() {
    setOpen(null)
    trigger.current?.focus()
  }
  useEffect(() => {
    if (!open) return
    panel.current?.querySelector<HTMLAnchorElement>('a')?.focus()
    const outside = (e: PointerEvent | FocusEvent) => {
      if (e.target instanceof Node && !root.current?.contains(e.target)) setOpen(null)
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
    }
  }, [open])
  return (
    <nav
      className="orbit-nav"
      aria-label="Dock Orbite"
      ref={root}
      onKeyDown={(e) => {
        if (open && e.key === 'Escape') {
          e.preventDefault()
          close()
        }
      }}
    >
      <div className="orbit-bar">
        {(reversed ? [...sections].reverse() : sections).map((section) => {
          const active = section.links.some(
            ([path]) => pathname === path || pathname.startsWith(path + '/')
          )
          return (
            <button
              key={section.name}
              type="button"
              className="orbit-tab"
              data-active={active}
              aria-expanded={open === section}
              aria-controls={open === section ? 'orbit-panel' : undefined}
              onClick={(e) => {
                trigger.current = e.currentTarget
                setOpen(open === section ? null : section)
              }}
            >
              <section.icon size={19} strokeWidth={1.7} />
              {section.name}
            </button>
          )
        })}
      </div>
      {open && (
        <section id="orbit-panel" ref={panel} className="orbit-panel" aria-label={open.name}>
          <header>
            <strong>{open.name}</strong>
            <button type="button" aria-label="Fermer le panneau" onClick={close}>
              <X size={16} />
            </button>
          </header>
          {open.links.map(([to, label, Icon]) => (
            <NavLink key={to} to={to} end={to === '/'} onClick={close}>
              <Icon size={17} />
              {t('fr', label)}
            </NavLink>
          ))}
          {open.name === 'Système' && (
            <div className="orbit-options">
              <label>
                Thème{' '}
                <select
                  value={theme}
                  disabled={savingTheme}
                  onChange={async (e) => {
                    const value = e.target.value
                    if (value !== 'dark' && value !== 'light' && value !== 'system') return
                    setSavingTheme(true)
                    try {
                      await update({ theme: value })
                    } catch {
                      /* Le store expose l’erreur ci-dessous. */
                    } finally {
                      setSavingTheme(false)
                    }
                  }}
                >
                  <option value="dark">Sombre</option>
                  <option value="light">Clair</option>
                  <option value="system">Windows</option>
                </select>
              </label>
              {error && <p role="alert">{error}</p>}
              <button
                type="button"
                aria-pressed={reversed}
                onClick={() => {
                  localStorage.setItem(orderKey, reversed ? '0' : '1')
                  setReversed(!reversed)
                }}
              >
                <ArrowLeftRight size={17} />
                Inverser l’ordre du dock
              </button>
            </div>
          )}
        </section>
      )}
    </nav>
  )
}
