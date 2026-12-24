import { useEffect, useState, useRef } from 'react'
import { download, fmt, useLocal } from '../lib/studio'
import type { Row, Pin } from '@shared/studio'
import { request } from '../hooks/use-links'
import { unwrap } from '../lib/api'
const palette = ['#14b8cf', '#f59e0b', '#a78bfa', '#16b981', '#f472b6', '#4285ef']
export function Plot({
  rows,
  rate = false,
  utc = false
}: {
  rows: Row[]
  rate?: boolean
  utc?: boolean
}) {
  const [zoom, z] = useState(1),
    [back, b] = useState(0),
    [lo, l] = useState(''),
    [hi, h] = useState('')
  const [colors, color] = useLocal<Record<string, string>>('channels', {})
  const [hide, toggle] = useState<string[]>([]),
    [cursor, measure] = useState(1)
  const size = Math.min(rows.length, Math.max(3, Math.ceil(rows.length / zoom)))
  const end = rows.length - Math.min(back, rows.length - size)
  const data = rows.slice(end - size, end)
  const keys = Array.from(new Set(data.flatMap((r) => Object.keys(r.values)))).slice(0, 16)
  const visible = keys.filter((k) => !hide.includes(k))
  const all = data.flatMap((r) => visible.map((k) => r.values[k]).filter(Number.isFinite))
  const min = lo === '' ? Math.min(...all) : +lo,
    max = hi === '' ? Math.max(...all) : +hi
  const width = 900
  const x = (i: number) => (size === 1 ? width / 2 : (width * i) / (size - 1))
  const y = (a: number) => (max === min ? 93 : 178 - ((a - min) * 168) / (max - min))
  const point = data[Math.round(cursor * (size - 1))]
  const span = (data.at(-1)?.t ?? 0) - (data[0]?.t ?? 0)
  if (!rows.length) return <p>En attente de mesures numériques.</p>
  return (
    <div className="lab">
      <div className="tools">
        <label>
          Zoom ×{zoom}
          <input type="range" min="1" max="25" value={zoom} onChange={(e) => z(+e.target.value)} />
        </label>
        <label>
          Recul
          <input
            type="range"
            min="0"
            max={rows.length - size}
            value={Math.min(back, rows.length - size)}
            onChange={(e) => b(+e.target.value)}
          />
        </label>
        {[
          ['Min', lo, l],
          ['Max', hi, h]
        ].map(([label, v, set]) => (
          <label key={String(label)}>
            {String(label)}
            <input
              type="number"
              placeholder="Auto"
              value={String(v)}
              onChange={(e) => (set as typeof l)(e.target.value)}
            />
          </label>
        ))}
        <button
          onClick={() =>
            download(
              'mesures.csv',
              [
                (utc ? 'Heure locale du lieu;' : 'UTC;') +
                  keys
                    .map(
                      (k) => '"' + (/^[=+@-]/.test(k) ? "'" : '') + k.replaceAll('"', '""') + '"'
                    )
                    .join(';'),
                ...data.map((r) =>
                  [
                    utc ? new Date(r.t).toISOString().slice(0, 16) : new Date(r.t).toISOString(),
                    ...keys.map((k) => (Number.isFinite(r.values[k]) ? r.values[k] : ''))
                  ].join(';')
                )
              ].join('\r\n')
            )
          }
        >
          CSV
        </button>
      </div>
      {all.length > 0 && max >= min ? (
        <>
          <svg
            className="chart"
            viewBox="0 0 900 190"
            preserveAspectRatio="none"
            onPointerMove={(e) => {
              const r = e.currentTarget.getBoundingClientRect()
              measure(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)))
            }}
          >
            {keys.map((k, i) => {
              const pts = data.flatMap((r, j) =>
                Number.isFinite(r.values[k]) ? [[x(j), y(r.values[k])]] : []
              )
              return (
                !hide.includes(k) && (
                  <g key={k} stroke={colors[k] || palette[i % 6]} fill="none" strokeWidth="2">
                    <polyline points={pts.join(' ')} />
                    {pts.length < 80 &&
                      pts.map(([a, v], j) => <circle key={j} cx={a} cy={v} r={2} />)}
                  </g>
                )
              )
            })}
            <path d={'M' + cursor * 900 + ' 0v190'} stroke="currentColor" strokeDasharray="4 4" />
          </svg>
          <p>
            {fmt(min)} → {fmt(max)} ·{' '}
            {new Date(data[0].t).toLocaleString('fr-FR', utc ? { timeZone: 'UTC' } : {})} —{' '}
            {new Date(data.at(-1)!.t).toLocaleString('fr-FR', utc ? { timeZone: 'UTC' } : {})}{' '}
            {rate && span > 0 ? ' · ≈ ' + fmt(((size - 1) * 1000) / span, ' Hz reçus') : ''}
          </p>
        </>
      ) : (
        <p>Vérifiez les axes et les courbes visibles.</p>
      )}
      <strong>
        Mesure ·{' '}
        {point && new Date(point.t).toLocaleString('fr-FR', utc ? { timeZone: 'UTC' } : {})}
      </strong>
      {keys.map((k, i) => {
        const a = data.map((r) => r.values[k]).filter(Number.isFinite)
        return (
          <div className="tools" key={k}>
            <input
              aria-label={'Couleur ' + k}
              type="color"
              value={colors[k] || palette[i % 6]}
              onChange={(e) => color({ ...colors, [k]: e.target.value })}
            />
            <label>
              <input
                type="checkbox"
                checked={!hide.includes(k)}
                onChange={() =>
                  toggle(hide.includes(k) ? hide.filter((v) => v !== k) : [...hide, k])
                }
              />
              {k}
            </label>
            <b>{fmt(point?.values[k])}</b>min {fmt(Math.min(...a))} · moy.{' '}
            {fmt(a.reduce((p, v) => p + v, 0) / a.length)} · max {fmt(Math.max(...a))}
          </div>
        )
      })}
    </div>
  )
}
export function Console({ id, baud }: { id: string; baud?: number }) {
  const [rows, set] = useState<Row[]>([]),
    [pins, update] = useState<Pin[]>([]),
    [pause, hold] = useState(false),
    [search, filter] = useState(''),
    [error, fail] = useState(''),
    [stamp, time] = useState(true)
  const last = useRef(0)
  useEffect(() => {
    let active = true,
      timer: number
    async function poll() {
      try {
        const r = await unwrap(window.nexus.scope({ id, after: last.current }))
        if (!active) return
        if (r.rows.length) {
          last.current = r.rows.at(-1)!.seq!
          set((old) => old.concat(r.rows).slice(-3000))
        }
        update(r.pins)
        fail('')
      } catch (e) {
        fail(String(e))
      }
      if (active) timer = window.setTimeout(poll, 200)
    }
    if (!pause) void poll()
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [id, pause])
  const lines = rows
    .filter((r) => r.line?.toLowerCase().includes(search.toLowerCase()))
    .map((r) => (stamp ? new Date(r.t).toLocaleTimeString() + ' ' : '') + r.line)
  return (
    <div className="lab">
      <div className="tools">
        <button onClick={() => hold(!pause)}>{pause ? 'Reprendre' : 'Pause'}</button>
        <button onClick={() => set([])}>Effacer</button>
        <input
          placeholder="Rechercher un message"
          value={search}
          onChange={(e) => filter(e.target.value)}
        />
        <label>
          <input type="checkbox" checked={stamp} onChange={() => time(!stamp)} />
          Horodatage
        </label>
        <button onClick={() => download(id + '.txt', lines.join('\r\n'))}>Journal TXT</button>
      </div>
      <div
        role="log"
        className="flex h-40 flex-col-reverse overflow-auto rounded-lg bg-bg p-3 font-mono"
      >
        {lines
          .slice(-500)
          .reverse()
          .map((line, i) => (
            <span className="break-all" key={i}>
              {line}
            </span>
          ))}
      </div>
      {error && <p role="alert">{error}</p>}
      <details open>
        <summary>Oscilloscope série</summary>
        <Plot rate rows={rows.filter((r) => Object.keys(r.values).length)} />
        <p>
          8N1 · au plus {Math.floor((baud || 115200) / 10)} octets/s. La cadence des lignes reçues
          dépend de leur longueur et du tampon USB. Affichage limité aux 3 000 dernières lignes,
          pertes possibles en pause ou forte charge.
        </p>
      </details>
      <details open>
        <summary>Broches GPIO</summary>
        {!pins.length && <p>En attente d’un état GPIO compatible.</p>}
        <div className="tiles">
          {pins.map((p) => (
            <article key={p.n}>
              <strong>
                GPIO {p.n} · {p.mode === 'in' ? 'Entrée' : 'Sortie'} · {p.value ? 'HIGH' : 'LOW'}
              </strong>
              <p>
                Analogique {fmt(p.analog)} · PWM {fmt(p.pwm)}
              </p>
              {p.writable && p.mode === 'out' && (
                <button
                  disabled={pause}
                  onClick={() => {
                    if (confirm('Basculer GPIO ' + p.n + ' ?'))
                      void request({ op: 'gpio', id, n: p.n, value: p.value ? 0 : 1 }).catch((e) =>
                        fail(String(e))
                      )
                  }}
                >
                  Basculer
                </button>
              )}
            </article>
          ))}
        </div>
      </details>
    </div>
  )
}
