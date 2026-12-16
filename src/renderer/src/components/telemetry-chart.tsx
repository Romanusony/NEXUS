import { useLayoutEffect, useRef, useState } from 'react'
import type { TelemetryPoint } from '@shared/types/ipc'
import { useI18n } from '../hooks/use-i18n'
import { formatRelativeTime } from '../lib/format'

const DEFAULT_SIZE = { width: 560, height: 172 }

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
  const chartRef = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState(DEFAULT_SIZE)
  const series = points.filter((point) => point.metricKey === metricKey)

  useLayoutEffect(() => {
    const element = chartRef.current
    if (!element) return
    const measure = (): void => {
      const { width, height } = element.getBoundingClientRect()
      if (width <= 0 || height <= 0) return
      const next = { width: Math.round(width), height: Math.round(height) }
      setSize((current) =>
        current.width === next.width && current.height === next.height
          ? current
          : next
      )
    }
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    window.addEventListener('resize', measure)
    measure()
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [])

  if (series.length === 0) {
    return (
      <div className="flex h-full min-h-0 flex-col rounded-lg border border-border bg-raised/30 p-3">
        <p className="telemetry-chart-title font-medium">{label}</p>
        <p className="telemetry-chart-summary mt-3 text-muted">{t('history.empty')}</p>
      </div>
    )
  }

  const values = series.map((point) => point.value)
  const rawMin = Math.min(...values)
  const rawMax = Math.max(...values)
  const spread = rawMax - rawMin || Math.max(Math.abs(rawMin) * 0.1, 1)
  const min = rawMin - spread * 0.08
  const max = rawMax + spread * 0.08
  const firstAt = series[0]?.recordedAt ?? 0
  const lastAt = series.at(-1)?.recordedAt ?? firstAt
  const duration = lastAt - firstAt || 1

  // Keep the labels readable by adding ticks only when the resized chart has room.
  const yIntervals = Math.max(1, Math.min(6, Math.floor(size.height / 48)))
  const xIntervals = Math.max(1, Math.min(6, Math.floor(size.width / 120)))
  const axisFont = 11
  const leftPad = Math.max(30, axisFont * 3.2)
  const rightPad = 8
  const topPad = 8
  const showTimeLabels = size.width >= 240
  const bottomPad = showTimeLabels ? axisFont + 7 : 6
  const plotWidth = Math.max(1, size.width - leftPad - rightPad)
  const plotHeight = Math.max(1, size.height - topPad - bottomPad)
  const coordinates = series.map((point) => ({
    x: leftPad + ((point.recordedAt - firstAt) / duration) * plotWidth,
    y: topPad + ((max - point.value) / (max - min)) * plotHeight
  }))

  return (
    <div className="flex h-full min-h-0 flex-col rounded-lg border border-border bg-raised/30 p-3">
      <div className="flex items-baseline justify-between gap-2">
        <p className="telemetry-chart-title min-w-0 truncate font-medium">{label}</p>
        <p className="telemetry-chart-value shrink-0 text-muted">
          {series.at(-1)?.value.toFixed(precision)}{unit ? ` ${unit}` : ''}
        </p>
      </div>
      <div ref={chartRef} className="relative min-w-0 min-h-12 flex-1">
        <svg
          role="img"
          aria-label={`Historique ${label}`}
          viewBox={`0 0 ${size.width} ${size.height}`}
          className="absolute inset-0 block h-full w-full"
          preserveAspectRatio="none"
        >
          {Array.from({ length: yIntervals + 1 }, (_, index) => {
            const fraction = index / yIntervals
            const y = topPad + fraction * plotHeight
            const tick = max - fraction * (max - min)
            return (
              <g key={`y-${index}`}>
                <line
                  x1={leftPad}
                  x2={size.width - rightPad}
                  y1={y}
                  y2={y}
                  className="stroke-border"
                  strokeWidth="1"
                />
                <text
                  x={leftPad - 6}
                  y={y + axisFont * 0.35}
                  textAnchor="end"
                  className="fill-muted"
                  fontSize={axisFont}
                >
                  {tick.toFixed(precision)}
                </text>
              </g>
            )
          })}
          {Array.from({ length: xIntervals + 1 }, (_, index) => {
            const fraction = index / xIntervals
            const x = leftPad + fraction * plotWidth
            const at = firstAt + fraction * duration
            const anchor = index === 0 ? 'start' : index === xIntervals ? 'end' : 'middle'
            return (
              <g key={`x-${index}`}>
                <line
                  x1={x}
                  x2={x}
                  y1={topPad}
                  y2={topPad + plotHeight}
                  className="stroke-border"
                  strokeWidth="1"
                  opacity="0.45"
                />
                {showTimeLabels ? (
                  <text
                    x={x}
                    y={size.height - 2}
                    textAnchor={anchor}
                    className="fill-muted"
                    fontSize={axisFont}
                  >
                    {formatRelativeTime(at)}
                  </text>
                ) : null}
              </g>
            )
          })}
          <polyline
            points={coordinates.map(({ x, y }) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')}
            fill="none"
            className="stroke-accent"
            strokeWidth={Math.max(1.5, Math.min(3, size.width / 180))}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {coordinates.length === 1 && coordinates[0] ? (
            <circle
              cx={coordinates[0].x}
              cy={coordinates[0].y}
              r={Math.max(2.5, axisFont / 3)}
              className="fill-accent"
            />
          ) : null}
        </svg>
      </div>
      <div className="telemetry-chart-summary mt-1 flex flex-wrap justify-between gap-x-3 text-muted">
        <span>Min {rawMin.toFixed(precision)}{unit ? ` ${unit}` : ''}</span>
        <span>Max {rawMax.toFixed(precision)}{unit ? ` ${unit}` : ''}</span>
      </div>
    </div>
  )
}
