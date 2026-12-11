import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Pencil, Pin, PinOff, X } from 'lucide-react'
import type { FloatingWidgetRecord } from '@shared/types/floating-widget'
import type { DeviceRecord } from '@shared/types/project'
import type { DiagnosticsInfo } from '@shared/types/ipc'
import type { Settings } from '@shared/schemas/settings'
import { WIDGET_REGISTRY } from './components/widget-registry'
import './styles.css'
import { useI18n } from './hooks/use-i18n'

function FloatingWidgetApp(): React.JSX.Element {
  const { t } = useI18n()
  const widgetId = new URLSearchParams(location.search).get('widgetId')
  const [widget, setWidget] = useState<FloatingWidgetRecord | null>(null)
  const [devices, setDevices] = useState<DeviceRecord[]>([])
  const [diagnostics, setDiagnostics] = useState<DiagnosticsInfo | null>(null)
  const [settings, setSettings] = useState<Settings | null>(null)

  useEffect(() => {
    if (!widgetId) return
    let active = true
    const refresh = async (): Promise<void> => {
      const [widgetResult, deviceResult, diagnosticsResult, settingsResult] = await Promise.all([
        window.nexus.widgets.get(widgetId),
        window.nexus.devices.list(),
        window.nexus.diagnostics.get(),
        window.nexus.settings.get()
      ])
      if (!active) return
      if (widgetResult.ok) setWidget(widgetResult.data)
      if (deviceResult.ok) setDevices(deviceResult.data)
      if (diagnosticsResult.ok) setDiagnostics(diagnosticsResult.data)
      if (settingsResult.ok) setSettings(settingsResult.data)
    }
    void refresh()
    const unsubscribe = window.nexus.mqtt.onDeviceUpdate((device) => {
      setDevices((current) => current.map((item) => (item.id === device.id ? device : item)))
    })
    return () => {
      active = false
      unsubscribe()
    }
  }, [widgetId])

  if (!widgetId || !widget)
    return <div className="p-4 text-xs text-muted">{t('widget.loading')}…</div>
  const Definition = WIDGET_REGISTRY[widget.item.type]
  const Component = Definition.Component
  const update = (patch: Parameters<typeof window.nexus.widgets.update>[1]): void => {
    void window.nexus.widgets.update(widget.id, patch).then((result) => {
      if (result.ok) setWidget(result.data)
    })
  }

  return (
    <div className="flex h-screen flex-col overflow-hidden rounded-xl border border-border bg-surface text-text shadow-2xl">
      <header
        className={`flex h-9 shrink-0 items-center gap-2 border-b border-border bg-raised px-2 ${widget.locked ? '' : 'widget-drag'}`}
      >
        <span className="widget-title min-w-0 flex-1 truncate font-medium">
          {widget.item.config.title ?? Definition.label}
        </span>
        <button
          type="button"
          title={t('widget.editInNexus')}
          onClick={() => void window.nexus.widgets.edit(widget.id)}
          className="widget-no-drag rounded p-1 text-muted hover:text-accent"
        >
          <Pencil size={13} />
        </button>
        <button
          type="button"
          title={widget.alwaysOnTop ? 'Désépingler' : 'Garder au premier plan'}
          onClick={() => update({ alwaysOnTop: !widget.alwaysOnTop })}
          className="widget-no-drag rounded p-1 text-muted hover:text-text"
        >
          {widget.alwaysOnTop ? <Pin size={13} /> : <PinOff size={13} />}
        </button>
        <button
          type="button"
          title={widget.locked ? 'Déverrouiller le déplacement' : 'Verrouiller le déplacement'}
          onClick={() => update({ locked: !widget.locked })}
          className="widget-no-drag rounded px-1 text-[10px] text-muted hover:text-text"
        >
          {widget.locked ? 'Verrouillé' : 'Déplaçable'}
        </button>
        <input
          aria-label={t('widget.opacity')}
          title={t('widget.opacity')}
          type="range"
          min="35"
          max="100"
          value={Math.round(widget.opacity * 100)}
          onChange={(event) => update({ opacity: Number(event.target.value) / 100 })}
          className="widget-no-drag w-14"
        />
        <button
          type="button"
          title={t('widget.close')}
          onClick={() => void window.nexus.widgets.close(widget.id)}
          className="widget-no-drag rounded p-1 text-muted hover:text-danger"
        >
          <X size={14} />
        </button>
      </header>
      <main className="widget-content min-h-0 flex-1 overflow-auto p-2">
        <Component config={widget.item.config} devices={devices} diagnostics={diagnostics} wledStrips={settings?.wledStrips} wledGroups={settings?.wledGroups} />
      </main>
    </div>
  )
}

createRoot(document.getElementById('root') as HTMLElement).render(
  <StrictMode>
    <FloatingWidgetApp />
  </StrictMode>
)
