import { useLinks } from '../hooks/use-links'
import type { WidgetRenderProps } from './dashboard-widgets'
import { Card } from './ui'

export function UsbMetricWidget({ config }: WidgetRenderProps) {
  const link = useLinks().find((item) => item.manifest?.id === config.usbDeviceId)
  const metric = link?.manifest?.metrics.find((item) => item.id === config.usbMetricId)
  const value = metric ? link?.values?.[metric.id] : undefined
  return (
    <Card className="h-full overflow-auto p-3">
      <p className="text-xs text-muted">{config.title || metric?.label || 'Mesure USB'}</p>
      <p className="text-lg font-semibold tabular-nums">
        {value == null ? '—' : typeof value === 'boolean' ? (value ? 'Oui' : 'Non') : value}
        {typeof value === 'number' && metric?.unit ? ' ' + metric.unit : ''}
      </p>
      {value == null && <p className="text-xs text-muted">{link ? 'En attente de données' : 'Appareil indisponible'}</p>}
    </Card>
  )
}
