import './studio.css'
import { lazy, Suspense, useEffect } from 'react'
import { Navigate, Route, Routes, useNavigate } from 'react-router-dom'
import { RotateCcw } from 'lucide-react'
import logoUrl from '@assets/branding/app-icon/nexus-icone.svg'
import { Sidebar } from './components/sidebar'
import { useLocation } from 'react-router-dom'
import { Button } from './components/ui'
import { useApplyTheme } from './hooks/use-apply-theme'
import { useDiagnostics } from './hooks/use-diagnostics'
import { useDeviceStore } from './store/device-store'
import { useSettingsStore } from './store/settings-store'
import { useDashboardStore } from './store/dashboard-store'

const Page_weather = lazy(() => import('./pages/weather'))
const Page_sensors = lazy(() => import('./pages/sensors'))
const Page_home = lazy(() => import('./pages/home'))
const Page_remote = lazy(() => import('./pages/remote'))
const Page_parts = lazy(() => import('./pages/parts'))
const Page_rules = lazy(() => import('./pages/rules'))
const Page_flash = lazy(() => import('./pages/flash'))
const GoveePage = lazy(() => import('./pages/govee'))
const UsbPage = lazy(() => import('./pages/usb'))
const DashboardPage = lazy(() =>
  import('./pages/dashboard').then((module) => ({ default: module.DashboardPage }))
)
const DeviceDetailPage = lazy(() =>
  import('./pages/device-detail').then((module) => ({ default: module.DeviceDetailPage }))
)
const DevicesPage = lazy(() =>
  import('./pages/devices').then((module) => ({ default: module.DevicesPage }))
)
const DiagnosticsPage = lazy(() =>
  import('./pages/diagnostics').then((module) => ({ default: module.DiagnosticsPage }))
)
const WledPage = lazy(() => import('./pages/wled').then((module) => ({ default: module.WledPage })))
const ProjectDetailPage = lazy(() =>
  import('./pages/project-detail').then((module) => ({ default: module.ProjectDetailPage }))
)
const ProjectsPage = lazy(() =>
  import('./pages/projects').then((module) => ({ default: module.ProjectsPage }))
)
const SettingsPage = lazy(() =>
  import('./pages/settings').then((module) => ({ default: module.SettingsPage }))
)
const FirmwareConfigPage = lazy(() =>
  import('./pages/firmware-config').then((module) => ({ default: module.FirmwareConfigPage }))
)

function Splash(): React.JSX.Element {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 bg-bg">
      <img src={logoUrl} alt="NEXUS" className="size-16 rounded-2xl shadow-lg" />
      <div className="text-center">
        <p className="text-sm font-semibold tracking-[0.2em]">NEXUS</p>
        <p className="mt-1 text-xs text-muted">Chargement…</p>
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
  const navigate = useNavigate()
  const route = useLocation()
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

  useEffect(
    () =>
      window.nexus.dashboards.onActivateWidget((target) => {
        sessionStorage.setItem('nexus.activate-widget', JSON.stringify(target))
        useDashboardStore.getState().select(target.dashboardId)
        navigate('/')
      }),
    [navigate]
  )

  useEffect(() => {
    void window.nexus.app.rendererReady()
  }, [])

  useApplyTheme(settings)

  if (loading && !settings) {
    return <Splash />
  }

  if (!settings) {
    return <StartError message={error ?? 'Paramètres indisponibles.'} onRetry={() => void load()} />
  }

  return (
    <div className="flex h-full flex-col bg-bg">
      <div className="flex min-h-0 flex-1">
        <Sidebar mqttStatus={diagnostics?.mqttStatus} />
        <main key={route.pathname} className="min-w-0 flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-none px-4 pb-6 pt-9 sm:px-6">
            <Suspense
              fallback={
                <div role="status" className="py-8 text-sm text-muted">
                  Ouverture de la page…
                </div>
              }
            >
              <Routes>
                <Route path="/" element={<DashboardPage />} />
                <Route path="/projects" element={<ProjectsPage />} />
                <Route path="/projects/:id" element={<ProjectDetailPage />} />
                <Route path="/devices" element={<DevicesPage />} />
                <Route path="/devices/:id" element={<DeviceDetailPage />} />
                <Route path="/diagnostics" element={<DiagnosticsPage />} />
                <Route path="/settings" element={<SettingsPage />} />
                <Route path="/wled" element={<WledPage />} />
                <Route path="/govee" element={<GoveePage />} />
                <Route path="/usb" element={<UsbPage />} />
                <Route path="/firmware" element={<FirmwareConfigPage />} />
                <Route path="/weather" element={<Page_weather mode="weather" />} />
                <Route path="/bmx" element={<Page_weather mode="bmx" />} />
                <Route path="/drone" element={<Page_weather mode="drone" />} />
                <Route path="/sensors" element={<Page_sensors />} />
                <Route path="/home" element={<Page_home />} />
                <Route path="/remote" element={<Page_remote />} />
                <Route path="/parts" element={<Page_parts />} />
                <Route path="/rules" element={<Page_rules />} />
                <Route path="/flash" element={<Page_flash />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
          </div>
        </main>
      </div>
    </div>
  )
}
