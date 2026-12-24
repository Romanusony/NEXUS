import { Compact } from './components/compact'
import { telemetryValues } from './lib/telemetry'
import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { ExternalLink, RadioTower } from 'lucide-react'
import type { DeviceRecord } from '@shared/types/project'
import type { DiagnosticsInfo } from '@shared/types/ipc'
import { Badge, Button, Card } from './components/ui'
import { DEVICE_STATUS_KEYS, DEVICE_STATUS_TONES } from './lib/device-status'
import { errorMessage } from './lib/api'
import './styles.css'
import { useI18n } from './hooks/use-i18n'

function QuickPanelApp(): React.JSX.Element {
  const { t } = useI18n()
  const [devices, setDevices] = useState<DeviceRecord[]>([])
  const [diagnostics, setDiagnostics] = useState<DiagnosticsInfo | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    let active = true
    void Promise.all([window.nexus.devices.list(), window.nexus.diagnostics.get()])
      .then(([deviceResult, diagnosticResult]) => {
        if (!active) return
        if (deviceResult.ok) setDevices(deviceResult.data)
        else setError(deviceResult.error.message)
        if (diagnosticResult.ok) setDiagnostics(diagnosticResult.data)
        else setError(diagnosticResult.error.message)
      })
      .catch((cause: unknown) => setError(errorMessage(cause)))
    const unsubscribe = window.nexus.mqtt.onDeviceUpdate((device) =>
      setDevices((items) => {
        const exists = items.some((item) => item.id === device.id)
        return exists
          ? items.map((item) => (item.id === device.id ? device : item))
          : [device, ...items]
      })
    )
    return () => {
      active = false
      unsubscribe()
    }
  }, [])
  return (
    <div className="flex h-screen flex-col overflow-hidden rounded-xl border border-border bg-bg p-3 text-text shadow-2xl">
      <header className="flex items-center justify-between px-1 pb-3">
        <div>
          <p className="text-sm font-semibold">NEXUS</p>
          <p className="text-[11px] text-muted">{t('quickPanel.title')}</p>
        </div>
        <Badge tone={diagnostics?.mqttStatus === 'connected' ? 'success' : 'neutral'}>
          <RadioTower size={12} /> {diagnostics?.mqttStatus ?? '…'}
        </Badge>
      </header>
      {error ? <p className="mb-2 text-xs text-danger">{error}</p> : null}
      <div className="min-h-0 flex-1 space-y-2 overflow-auto">
        <Compact />
        {devices.length === 0 ? (
          <Card className="p-4 text-center text-xs text-muted">{t('quickPanel.empty')}</Card>
        ) : (
          devices.map((device) => (
            <Card key={device.id} className="flex items-center justify-between gap-2 px-3 py-2.5">
              <div className="min-w-0">
                <p className="truncate text-xs font-medium">
                  {device.name}{' '}
                  {telemetryValues(device).temperature != null
                    ? telemetryValues(device).temperature + ' °C'
                    : ''}
                </p>
                <p className="text-[10px] text-muted">
                  {device.lastSeenAt
                    ? new Date(device.lastSeenAt).toLocaleTimeString('fr-FR')
                    : t('device.noMetricsReceived')}
                </p>
              </div>
              <Badge tone={DEVICE_STATUS_TONES[device.status]}>
                {t(DEVICE_STATUS_KEYS[device.status])}
              </Badge>
            </Card>
          ))
        )}
      </div>
      <Button
        variant="primary"
        className="mt-3 w-full"
        onClick={() => void window.nexus.app.showMain()}
      >
        <ExternalLink size={14} /> {t('quickPanel.openNexus')}
      </Button>
      <p className="px-1 pt-2 text-[10px] leading-relaxed text-muted">
        {t('quickPanel.desktopNote')}
      </p>
    </div>
  )
}

createRoot(document.getElementById('root') as HTMLElement).render(
  <StrictMode>
    <QuickPanelApp />
  </StrictMode>
)
