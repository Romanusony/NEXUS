import { useEffect } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { RotateCcw } from 'lucide-react'
import logoUrl from '@assets/branding/app-icon/nexus-icone.svg'
import { Sidebar } from './components/sidebar'
import { TitleBar } from './components/title-bar'
import { Button } from './components/ui'
import { useApplyTheme } from './hooks/use-apply-theme'
import { useDiagnostics } from './hooks/use-diagnostics'
import { DashboardPage } from './pages/dashboard'
import { DeviceDetailPage } from './pages/device-detail'
import { DevicesPage } from './pages/devices'
import { DiagnosticsPage } from './pages/diagnostics'
import { ProjectDetailPage } from './pages/project-detail'
import { ProjectsPage } from './pages/projects'
import { SettingsPage } from './pages/settings'
import { useDeviceStore } from './store/device-store'
import { useSettingsStore } from './store/settings-store'

function Splash(): React.JSX.Element {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 bg-bg">
      <img src={logoUrl} alt="NEXUS" className="size-16 rounded-2xl shadow-lg" />
      <div className="text-center">
        <p className="text-sm font-semibold tracking-[0.2em]">NEXUS</p>
        <p className="mt-1 text-xs text-muted">Chargement de l'environnement local…</p>
      </div>
    </div>
  )
}

function StartError({
  message,
  onRetry
}: {
  message: string
  onRetry: () => void
}): React.JSX.Element {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 bg-bg px-6">
      <img src={logoUrl} alt="NEXUS" className="size-14 rounded-2xl" />
      <div className="max-w-md text-center">
        <p className="text-sm font-semibold">NEXUS n'a pas pu démarrer</p>
        <p className="mt-1 text-xs leading-relaxed text-muted">{message}</p>
      </div>
      <Button variant="primary" onClick={onRetry}>
        <RotateCcw size={14} />
        Réessayer
      </Button>
    </div>
  )
}

export default function App(): React.JSX.Element {
  const settings = useSettingsStore((state) => state.settings)
  const loading = useSettingsStore((state) => state.loading)
  const error = useSettingsStore((state) => state.error)
  const load = useSettingsStore((state) => state.load)
  const loadDevices = useDeviceStore((state) => state.load)
  const applyMqttUpdate = useDeviceStore((state) => state.applyMqttUpdate)
  const { data: diagnostics } = useDiagnostics(5000)

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    void loadDevices()
    return window.nexus.mqtt.onDeviceUpdate(applyMqttUpdate)
  }, [loadDevices, applyMqttUpdate])

  useApplyTheme(settings)

  if (loading && !settings) {
    return <Splash />
  }

  if (!settings) {
    return <StartError message={error ?? 'Paramètres indisponibles.'} onRetry={() => void load()} />
  }

  return (
    <div className="flex h-full flex-col bg-bg">
      <TitleBar />
      <div className="flex min-h-0 flex-1">
        <Sidebar mqttStatus={diagnostics?.mqttStatus} />
        <main className="min-w-0 flex-1 overflow-y-auto">
          <div className="mx-auto max-w-6xl px-6 py-6">
            <Routes>
              <Route path="/" element={<DashboardPage />} />
              <Route path="/projects" element={<ProjectsPage />} />
              <Route path="/projects/:id" element={<ProjectDetailPage />} />
              <Route path="/devices" element={<DevicesPage />} />
              <Route path="/devices/:id" element={<DeviceDetailPage />} />
              <Route path="/diagnostics" element={<DiagnosticsPage />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </div>
        </main>
      </div>
    </div>
  )
}
