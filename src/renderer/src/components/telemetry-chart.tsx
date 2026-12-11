import type { TelemetryPoint } from '@shared/types/ipc'
import { useI18n } from '../hooks/use-i18n'
import { formatRelativeTime } from '../lib/format'

export function TelemetryChart({
  points,
  metricKey,
  label,
  unit,
  precision
}: {
  points: TelemetryPoint[]
  metricKey: string
  label: string
  unit: string
  precision: number
}): React.JSX.Element {
  const { t } = useI18n()
  const series = points.filter((point) => point.metricKey === metricKey)
  if (series.length === 0) {
    return (
      <div className="rounded-lg border border-border bg-raised/30 p-3">
        <p className="dashboard-widget-text font-medium">{label}</p>
        <p className="dashboard-widget-small mt-3 text-muted">{t('history.empty')}</p>
      </div>
    )
  }

  const width = 560
  const height = 172
  const padX = 36
  const padY = 18
  const values = series.map((point) => point.value)
  const rawMin = Math.min(...values)
  const rawMax = Math.max(...values)
  const spread = rawMax - rawMin || Math.max(Math.abs(rawMin) * 0.1, 1)
  const min = rawMin - spread * 0.08
  const max = rawMax + spread * 0.08
  const firstAt = series[0]?.recordedAt ?? 0
  const lastAt = series[series.length - 1]?.recordedAt ?? firstAt
  const duration = lastAt - firstAt || 1
  const plotWidth = width - padX * 2
  const plotHeight = height - padY * 2
  const coordinates = series.map((point) => {
    const x = padX + ((point.recordedAt - firstAt) / duration) * plotWidth
    const y = padY + ((max - point.value) / (max - min)) * plotHeight
    return { x, y }
  })

  return (
    <div className="rounded-lg border border-border bg-raised/30 p-3">
      <div className="flex items-baseline justify-between gap-2">
        <p className="dashboard-widget-text font-medium">{label}</p>
        <p className="dashboard-widget-small text-muted">
          {series.at(-1)?.value.toFixed(precision)}{unit ? ` ${unit}` : ''}
        </p>
      </div>
      <svg
        role="img"
        aria-label={`Historique ${label}`}
        viewBox={`0 0 ${width} ${height}`}
        className="dashboard-widget-chart-svg mt-2 w-full overflow-visible"
        preserveAspectRatio="none"
      >
        {[0, 0.5, 1].map((fraction) => {
          const y = padY + fraction * plotHeight
          return (
            <line
              key={fraction}
              x1={padX}
              x2={width - padX}
              y1={y}
              y2={y}
              className="stroke-border"
              strokeWidth="1"
            />
          )
        })}
        <polyline
          points={coordinates.map(({ x, y }) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')}
          fill="none"
          className="stroke-accent"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {coordinates.length === 1 && coordinates[0] ? (
          <circle
            cx={coordinates[0].x}
            cy={coordinates[0].y}
            r="4"
            className="fill-accent"
          />
        ) : null}
      </svg>
      <div className="dashboard-widget-small flex justify-between text-muted">
        <span>{formatRelativeTime(firstAt)}</span>
        <span>{formatRelativeTime(lastAt)}</span>
      </div>
      <p className="dashboard-widget-small mt-1 text-muted">
        Min {rawMin.toFixed(precision)}{unit ? ` ${unit}` : ''} · Max {rawMax.toFixed(precision)}{unit ? ` ${unit}` : ''}
      </p>
    </div>
  )
}
