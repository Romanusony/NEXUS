import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { useEffect, useRef, useState } from 'react'
import { variables, type Weather, type Field } from '@shared/weather'
import type { Place } from '@shared/studio'
import type { Responses } from '@shared/actions'
import { unwrap } from '../lib/api'
import { fmt } from '../lib/studio'
export function WeatherMap({
  place,
  select,
  w,
  index,
  change,
  height,
  light
}: {
  place: Place
  select: (p: Place) => void
  w?: Weather
  index: number
  change: (i: number) => void
  height: number
  light: boolean
}) {
  const initial = useRef(place)
  const el = useRef<HTMLDivElement>(null),
    map = useRef<L.Map | null>(null),
    panel = useRef<HTMLElement>(null)
  const [layer, choose] = useState<Field | 'radar'>('wind_speed_10m'),
    [frames, set] = useState<Responses['radar']>([]),
    [frame, seek] = useState(0),
    [play, toggle] = useState(false),
    [error, fail] = useState(''),
    [grid, sample] = useState<Responses['grid']>([])
  const radar = layer === 'radar'
  const focus = useRef(select)
  useEffect(() => {
    focus.current = select
  }, [select])
  useEffect(() => {
    const m = L.map(el.current!, { worldCopyJump: true, attributionControl: true }).setView(
      [initial.current.lat, initial.current.lon],
      10
    )
    map.current = m
    m.attributionControl.setPrefix(false)
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution:
        '© <a target="_blank" href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
    })
      .addTo(m)
      .on('tileerror', () => fail('Fond de carte indisponible.'))
    m.on('click', (e) => {
      const { lat, lng } = e.latlng.wrap()
      focus.current({ name: lat.toFixed(4) + ', ' + lng.toFixed(4), lat, lon: lng })
    })
    const resize = new ResizeObserver(() => m.invalidateSize())
    resize.observe(el.current!)
    return () => {
      resize.disconnect()
      m.remove()
      map.current = null
    }
  }, [])
  useEffect(() => {
    map.current?.panTo([place.lat, place.lon])
    const timer = setTimeout(() => {
      sample([])
      fail('')
      toggle(false)
    }, 0)
    return () => clearTimeout(timer)
  }, [place])
  useEffect(() => {
    if (!radar) return
    let active = true
    const load = () =>
      unwrap(window.nexus.studio({ op: 'radar' }))
        .then((data) => {
          if (active) {
            set(data)
            seek(Math.max(0, data.length - 1))
            if (!data.length) fail('Aucune observation.')
          }
        })
        .catch((e) => {
          if (active) fail(String(e))
        })
    void load()
    const timer = setInterval(load, 300000)
    return () => {
      active = false
      clearInterval(timer)
    }
  }, [radar])
  useEffect(() => {
    const m = map.current!,
      group = L.layerGroup().addTo(m)
    const center: L.LatLngTuple = [place.lat, place.lon]
    L.circleMarker(center, {
      radius: 7,
      color: '#fff',
      fillColor: '#05739e',
      fillOpacity: 1,
      weight: 3
    }).addTo(group)
    if (radar && frames[frame])
      L.tileLayer(frames[frame].url, {
        opacity: 0.7,
        maxNativeZoom: 7,
        maxZoom: 19,
        attribution: '<a target="_blank" href="https://www.rainviewer.com/">RainViewer</a>'
      })
        .addTo(group)
        .on('tileerror', () => fail('Trame radar indisponible.'))
    if (!radar && w) {
      const key = layer === 'wind_speed_10m' && height === 80 ? 'wind_speed_80m' : layer
      for (const p of [{ lat: place.lat, lon: place.lon, hourly: w.hourly }, ...grid]) {
        const t = p.hourly.time.indexOf(w.hourly.time[index])
        const v = p.hourly[key]?.[t]
        if (v == null) continue
        const angle = p.hourly[height === 80 ? 'wind_direction_80m' : 'wind_direction_10m']?.[t]
        const tip = document.createElement('div')
        tip.className = 'wind-label'
        if (angle != null && key.startsWith('wind_')) {
          const arrow = document.createElement('span')
          arrow.style.transform = 'rotate(' + (angle + 180) + 'deg)'
          arrow.textContent = '↑'
          tip.append(arrow)
          if (!light && v > 0) {
            arrow.className = 'wind-arrow'
            arrow.style.setProperty('--dx', Math.sin((angle * Math.PI) / 180) * -6 + 'px')
            arrow.style.setProperty('--dy', Math.cos((angle * Math.PI) / 180) * 6 + 'px')
            arrow.style.animationDuration = Math.max(0.55, 4 - v / 12) + 's'
          }
        }
        tip.append(document.createTextNode(fmt(v, variables[key][1])))
        L.marker([p.lat, p.lon], {
          interactive: false,
          icon: L.divIcon({
            html: tip,
            className: 'wx-marker',
            iconSize: [100, 32],
            iconAnchor: [50, 48]
          })
        }).addTo(group)
      }
    }
    return () => {
      group.remove()
    }
  }, [w, layer, index, frames, frame, place, height, grid, light, radar])
  const length = radar ? frames.length : (w?.hourly.time.length ?? 0)
  const pos = radar ? frame : index
  useEffect(() => {
    if (!play || !length) return
    const id = setTimeout(
      () => {
        if (radar) seek((pos + 1) % length)
        else change((pos + 1) % length)
      },
      radar ? 1800 : 950
    )
    return () => clearTimeout(id)
  }, [play, length, pos, radar, change])
  async function expand() {
    const m = map.current!
    const points = [-1, 0, 1].flatMap((x) =>
      [-1, 0, 1].flatMap((y) => {
        const c = m.latLngToContainerPoint([place.lat, place.lon])
        const p = m
          .containerPointToLatLng([c.x + x * m.getSize().x * 0.31, c.y + y * m.getSize().y * 0.29])
          .wrap()
        return x || y ? [{ lat: p.lat, lon: p.lng, name: 'Grille' }] : []
      })
    )
    const target = place
    try {
      const data = await unwrap(window.nexus.studio({ op: 'grid', points, timezone: w!.timezone }))
      if (target === current.current) sample(data)
    } catch (e) {
      fail(String(e))
    }
  }
  const current = useRef(place)
  useEffect(() => {
    current.current = place
  }, [place])
  return (
    <article ref={panel} className="map-panel">
      <div className="tools">
        <select
          aria-label="Couche météo"
          value={layer}
          onChange={(e) => {
            choose(e.target.value as typeof layer)
            toggle(false)
            fail('')
          }}
        >
          {(
            [
              'wind_speed_10m',
              'wind_gusts_10m',
              'temperature_2m',
              'precipitation',
              'cloud_cover',
              'visibility'
            ] as Field[]
          ).map((k) => (
            <option value={k} key={k}>
              {variables[k][0]}
            </option>
          ))}
          <option value="radar">Radar observé</option>
        </select>
        {!radar && w && <button onClick={expand}>Échantillonner autour du point</button>}
        <button
          onClick={() =>
            document.fullscreenElement
              ? document.exitFullscreen()
              : panel.current?.requestFullscreen()
          }
        >
          Plein écran
        </button>
      </div>
      <div className="wxmap" ref={el} />
      <div className="tools">
        <button disabled={!length} onClick={() => toggle(!play)}>
          {play ? 'Pause' : 'Animer'}
        </button>
        <input
          aria-label="Heure de la carte"
          className="flex-1"
          type="range"
          min="0"
          max={Math.max(0, length - 1)}
          value={pos}
          disabled={!length}
          onChange={(e) => {
            toggle(false)
            ;(radar ? seek : change)(+e.target.value)
          }}
        />
        {radar
          ? 'Radar passé · RainViewer ' +
            (frames[frame] ? new Date(frames[frame].time).toLocaleString() : '')
          : 'Prévision · ' + (w?.hourly.time[pos]?.replace('T', ' ') ?? '—')}
      </div>
      <p>
        Cliquez pour sélectionner le point.{' '}
        {radar
          ? 'Les zones sans couverture peuvent rester vides.'
          : 'Valeurs ponctuelles Open-Meteo. Les flèches indiquent le sens du déplacement de l’air.'}
      </p>
      {error && <p role="alert">{error}</p>}
    </article>
  )
}
