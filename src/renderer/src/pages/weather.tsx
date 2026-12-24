import { useEffect, useState } from 'react'
import { Cloud, CloudFog, CloudLightning, CloudRain, CloudSnow, Moon, Sun } from 'lucide-react'
import SunCalc from 'suncalc'
import { Link } from 'react-router-dom'
import { WeatherMap } from '../components/weather-map'
import { PageHeader } from '../components/page-header'
import { Plot } from '../components/scope'
import { unwrap } from '../lib/api'
import { fmt, useLocal } from '../lib/studio'
import { telemetryValues } from '../lib/telemetry'
import { useDeviceStore } from '../store/device-store'
import { useProjectStore } from '../store/project-store'
import type { Place } from '@shared/studio'
import {
  currentIndex,
  fields,
  variables,
  score,
  best,
  type Series,
  type Weather,
  type Limits
} from '@shared/weather'
type Spot = Place & { note?: string }
type Mode = 'drone' | 'weather' | 'bmx'
const names = { weather: 'NEXUS Weather', drone: 'NEXUS Drone', bmx: 'BMX Race' }
const id = (p: Place) => p.lat + ',' + p.lon
const defaults = { wind: 20, gust: 30, rain: 35, low: 3, high: 35 }
const labels = {
  wind: 'Vent km/h',
  gust: 'Rafales km/h',
  rain: 'Pluie %',
  low: 'Min °C',
  high: 'Max °C'
}
function Solar({ date, w, p }: { date: string; w: Weather; p: Place }) {
  const t = SunCalc.getTimes(
    new Date(Date.parse(date + 'T12:00:00Z') - (p.lon / 15) * 3600000),
    p.lat,
    p.lon
  )
  const show = (d: Date) =>
    isNaN(d.getTime())
      ? '—'
      : d.toLocaleTimeString('fr-FR', { timeZone: w.timezone, hour: '2-digit', minute: '2-digit' })
  return (
    <article>
      <h2>Soleil · {date}</h2>
      <p>
        Lever {show(t.sunrise)} · coucher {show(t.sunset)}
      </p>
      <p>
        Heure dorée ≈ {show(t.sunrise)} – {show(t.goldenHourEnd)} / {show(t.goldenHour)} –{' '}
        {show(t.sunset)}
      </p>
      <p>
        Heure bleue ≈ {show(t.dawn)} – {show(t.sunrise)} / {show(t.sunset)} – {show(t.dusk)} ·
        estimations SunCalc
      </p>
    </article>
  )
}
function Annual({ p }: { p: Place }) {
  const [year, change] = useState(new Date().getFullYear() - 1),
    [data, set] = useState<Series>(),
    [notice, message] = useState('')
  async function load() {
    set(undefined)
    message('Chargement…')
    try {
      set(await unwrap(window.nexus.studio({ op: 'archive', place: p, year })))
      message('')
    } catch (e) {
      message(String(e))
    }
  }
  return (
    <article>
      <h2>Historique annuel · réanalyse Open-Meteo</h2>
      <div className="tools">
        <input
          type="number"
          min="1940"
          max={new Date().getFullYear()}
          value={year}
          onChange={(e) => {
            change(+e.target.value)
            set(undefined)
          }}
        />
        <button onClick={load}>Consulter</button>
        {notice}
      </div>
      {data && (
        <>
          <p>
            {data.time[0]} — {data.time.at(-1)} · records froid{' '}
            {fmt(Math.min(...data.temperature_2m_min.filter((v) => v != null)), ' °C')} / chaud{' '}
            {fmt(Math.max(...data.temperature_2m_max.filter((v) => v != null)), ' °C')} · rafale
            exclue, vent max{' '}
            {fmt(Math.max(...data.wind_speed_10m_max.filter((v) => v != null)), ' km/h')}
          </p>
          <Plot
            rows={Array.from(new Set(data.time.map((t) => t.slice(0, 7)))).map((month) => {
              const series = (k: string) =>
                data[k].filter((v, i) => v != null && data.time[i].startsWith(month)) as number[]
              const temp = series('temperature_2m_mean'),
                rain = series('precipitation_sum'),
                wind = series('wind_speed_10m_max')
              return {
                t: Date.parse(month + '-15'),
                values: {
                  'Moyenne °C': temp.reduce((a, b) => a + b, 0) / temp.length,
                  'Cumul mm': rain.length ? rain.reduce((a, b) => a + b, 0) : NaN,
                  'Vent max km/h': Math.max(...wind)
                }
              }
            })}
          />
        </>
      )}
    </article>
  )
}
function Stations({ w }: { w: Weather }) {
  const devices = useDeviceStore((s) => s.devices),
    projects = useProjectStore((s) => s.projects),
    load = useProjectStore((s) => s.load)
  useEffect(() => {
    void load()
  }, [load])
  const local = devices.filter((d) =>
    projects.some((p) => p.id === d.projectId && p.typeId === 'weather-station')
  )
  return (
    <article>
      <h2>Stations ESP32 · mesures locales</h2>
      {!local.length && (
        <p>
          Pour comparer vos mesures au lieu choisi, associez vos appareils à un{' '}
          <Link to="/projects">projet Station météo</Link>.
        </p>
      )}
      {local.map((d) => (
        <div key={d.id}>
          <strong>
            {d.name} · {d.status} · dernier contact{' '}
            {d.lastSeenAt ? new Date(d.lastSeenAt).toLocaleString() : '—'}
          </strong>
          {Object.entries({
            temperature: 'temperature_2m',
            humidity: 'relative_humidity_2m',
            pressure: 'surface_pressure'
          }).map(([k, field]) => {
            const v = telemetryValues(d)[k],
              ref = w.current[field]
            return (
              <p key={k}>
                {k} · {fmt(v)} · écart au modèle {fmt(ref == null ? undefined : v - ref)}
              </p>
            )
          })}
        </div>
      ))}
      <Link to="/sensors">Historique des capteurs</Link>
    </article>
  )
}
function Sky({ w, light }: { w: Weather; light: boolean }) {
  const c = w.current.weather_code,
    day = w.current.is_day
  if (c == null) return null
  const [Icon, label] =
    c >= 95
      ? ([CloudLightning, 'Orage'] as const)
      : (c >= 71 && c <= 77) || c === 85 || c === 86
        ? ([CloudSnow, 'Neige'] as const)
        : c >= 51
          ? ([CloudRain, 'Précipitations'] as const)
          : c >= 45
            ? ([CloudFog, 'Brouillard'] as const)
            : c >= 2
              ? ([Cloud, 'Nuages'] as const)
              : day
                ? ([Sun, 'Ciel dégagé'] as const)
                : ([Moon, 'Nuit'] as const)
  return (
    <div className="flex items-center gap-3">
      <Icon className={light ? '' : 'sky'} size={52} strokeWidth={1.4} />
      <div>
        <h2>
          {label} · {day ? 'jour' : 'nuit'}
        </h2>
        <b className="text-3xl">{fmt(w.current.temperature_2m, ' °C')}</b>
      </div>
    </div>
  )
}
function condition(n: number | null) {
  return (
    <b
      className={
        n === null ? '' : n >= 1 ? 'text-danger' : n >= 0.75 ? 'text-warning' : 'text-success'
      }
    >
      {n === null ? 'Incomplet' : n >= 1 ? 'Seuil atteint' : n >= 0.75 ? 'Vigilance' : 'Favorable'}
    </b>
  )
}
export default function WeatherPage({ mode }: { mode: Mode }) {
  const drone = mode === 'drone',
    bmx = mode === 'bmx'
  const [place, select] = useLocal<Place>('place', { name: 'Paris', lat: 48.8566, lon: 2.3522 })
  const [spots, save] = useLocal<Spot[]>('spots.' + mode, [])
  const [light, lite] = useLocal('lightweather', false)
  const [profile, model] = useLocal('droneName', 'DJI Mini 3')
  const [profiles, configure] = useLocal<Record<string, Limits>>('limits.' + mode, {})
  const key = drone ? profile : 'BMX',
    limits = profiles[key] ?? defaults
  const [height, level] = useState(10),
    [query, type] = useState(''),
    [results, list] = useState<Place[]>([]),
    [error, fail] = useState(''),
    [notice, message] = useState('')
  const [data, set] = useState<{ p: Place; w: Weather }>(),
    [i, change] = useState(0),
    [tick, refresh] = useState(0),
    [comparison, compare] = useState<string[]>([])
  const w = data && id(place) === id(data.p) ? data.w : undefined
  const s = w?.hourly,
    start = w ? currentIndex(w) : 0,
    slot = w ? best(w, limits, height) : undefined
  useEffect(() => {
    let active = true
    async function get() {
      fail('')
      try {
        const value = await unwrap(window.nexus.studio({ op: 'forecast', place }))
        if (active) {
          set({ p: place, w: value })
          change(currentIndex(value))
        }
      } catch (e) {
        if (active) fail('Prévision indisponible · ' + String(e))
      }
    }
    void get()
    const t = setInterval(get, 900000)
    return () => {
      active = false
      clearInterval(t)
    }
  }, [place, tick])
  async function find() {
    try {
      const r = await unwrap(window.nexus.studio({ op: 'search', q: query }))
      list(r)
      message(r.length ? '' : 'Aucun résultat.')
    } catch (e) {
      message(String(e))
    }
  }
  const title = drone ? 'Spots' : bmx ? 'Pistes' : 'Lieux'
  const update = (p: Spot, patch: Partial<Spot>) =>
    save(spots.map((x) => (id(x) === id(p) ? { ...p, ...patch } : x)))
  const link = 'https://www.windy.com/?' + id(place) + ',11'
  return (
    <section className="lab">
      <PageHeader
        title={names[mode]}
        description={
          drone
            ? 'Aide météo uniquement. Ces seuils ne garantissent ni la sécurité ni l’autorisation du vol.'
            : bmx
              ? 'L’état réel de la piste peut différer des prévisions.'
              : 'Prévisions et mesures de vos stations.'
        }
        action={<Link to="/rules">Configurer les alertes</Link>}
      />
      <article>
        <form
          className="tools"
          onSubmit={(e) => {
            e.preventDefault()
            void find()
          }}
        >
          <input
            className="flex-1"
            required
            minLength={2}
            placeholder="Ville ou adresse en France"
            value={query}
            onChange={(e) => type(e.target.value)}
          />
          <button>Rechercher</button>
          <button
            type="button"
            onClick={() =>
              navigator.geolocation.getCurrentPosition(
                (r) =>
                  select({ name: 'Ma position', lat: r.coords.latitude, lon: r.coords.longitude }),
                () => message('Position indisponible. Choisissez un point sur la carte.'),
                { timeout: 10000 }
              )
            }
          >
            Ma position
          </button>
          <label>
            <input type="checkbox" checked={light} onChange={() => lite(!light)} />
            Mode léger
          </label>
        </form>
        <p>{notice}</p>
        {results.map((p, j) => (
          <button
            key={j}
            onClick={() => {
              select(p)
              list([])
            }}
          >
            {p.name}
          </button>
        ))}
        <div className="tools">
          <h2>{place.name}</h2>
          {place.lat.toFixed(4)} · {place.lon.toFixed(4)}
          <button
            disabled={spots.some((p) => id(p) === id(place))}
            onClick={() => save([...spots, place])}
          >
            ☆ Enregistrer
          </button>
          <button onClick={() => refresh(tick + 1)}>Actualiser</button>
        </div>
        {drone && (
          <div className="tools">
            <a target="_blank" rel="noreferrer" href={link}>
              Ouvrir dans Windy ↗
            </a>
            <a
              target="_blank"
              rel="noreferrer"
              href="https://www.service-public.gouv.fr/particuliers/vosdroits/R51382"
            >
              Restrictions · Géoportail ↗
            </a>
            <a target="_blank" rel="noreferrer" href="https://www.sia.aviation-civile.gouv.fr/">
              SIA France ↗
            </a>
          </div>
        )}
        {error ? <p role="alert">{error}</p> : !w ? <p>Chargement Open-Meteo…</p> : null}
        {w && (
          <p>
            Modèle Open-Meteo · {w.current.time.replace('T', ' ')} · {w.timezone} · récupéré le{' '}
            {new Date(w.at).toLocaleString()}{' '}
            {w.stale ? ' · données en cache, actualisation impossible' : ''}
          </p>
        )}
      </article>
      {(drone || bmx) && (
        <article>
          <h2>Mes seuils météo · exemples à ajuster</h2>
          <div className="tools">
            {drone && (
              <>
                <label>
                  Profil
                  <input list="profiles" value={profile} onChange={(e) => model(e.target.value)} />
                  <datalist id="profiles">
                    {Object.keys(profiles).map((p) => (
                      <option key={p}>{p}</option>
                    ))}
                  </datalist>
                </label>
                <label>
                  Vent
                  <select value={height} onChange={(e) => level(+e.target.value)}>
                    <option value={10}>10 m</option>
                    <option value={80}>80 m</option>
                  </select>
                </label>
              </>
            )}
            {(Object.keys(labels) as (keyof Limits)[]).map((k) => (
              <label key={k}>
                {labels[k]}
                <input
                  type="number"
                  value={limits[k]}
                  onChange={(e) =>
                    configure({
                      ...profiles,
                      [key]: {
                        ...limits,
                        [k]: ['low', 'high'].includes(k)
                          ? +e.target.value
                          : Math.max(1, +e.target.value)
                      }
                    })
                  }
                />
              </label>
            ))}
          </div>
          {drone && (
            <p>
              Hauteurs du vent au-dessus du sol modélisé. Un niveau de pression météo varie en
              altitude. Rafales à 10 m uniquement. Ces valeurs ne mesurent pas le vent à bord.
            </p>
          )}
          {w && !w.stale && s && (
            <div className="tools">
              {condition(score(s, i, limits, height))} · {s.time[i]?.replace('T', ' ')}
              {slot === undefined ? (
                <p>Aucun créneau de jour restant sous les seuils.</p>
              ) : (
                <button onClick={() => change(slot)}>
                  Meilleure heure du jour ·{' '}
                  {slot === start ? w.current.time.slice(11) : s.time[slot].slice(11)} –{' '}
                  {s.time[slot + 1]?.slice(11)} ·{' '}
                  {fmt(s['wind_speed_' + height + 'm'][slot], ' km/h')} · rafales{' '}
                  {fmt(s.wind_gusts_10m[slot], ' km/h')} · pluie{' '}
                  {fmt(s.precipitation_probability[slot], '%')}
                </button>
              )}
            </div>
          )}
          {bmx && s && (
            <p>
              Piste humide ·{' '}
              {s.precipitation.slice(Math.max(0, i - 3), i + 1).some((v) => v != null && v > 0)
                ? 'pluie prévue sur la période'
                : (s.precipitation_probability[i] ?? 0) >= limits.rain
                  ? 'risque élevé'
                  : 'état à vérifier sur place'}
              .
            </p>
          )}
        </article>
      )}
      {!bmx && (
        <WeatherMap
          place={place}
          select={select}
          w={w}
          index={i}
          change={change}
          height={height}
          light={light}
        />
      )}
      {w && s && (
        <>
          <article className="weather-hero">
            <Sky w={w} light={light} />
            <p>Conditions actuelles estimées · {w.current.time.slice(11)}</p>
            <div className="metrics">
              {fields.slice(1, 9).map((k) => (
                <div key={k}>
                  {variables[k][0]}
                  <strong>{fmt(w.current[k], variables[k][1])}</strong>
                </div>
              ))}
            </div>
          </article>
          <article>
            <h2>Prévision · {s.time[i]?.replace('T', ' ')}</h2>
            <div className="metrics">
              {fields
                .filter((k) => height === 80 || !k.includes('80m'))
                .map((k) => (
                  <div key={k}>
                    {variables[k][0]}
                    <strong>{fmt(s[k][i], variables[k][1])}</strong>
                  </div>
                ))}
            </div>
            <h2>Prochaines 24 h</h2>
            <div className="ribbon">
              {s.time.slice(start, start + 24).map((t, j) => {
                const a = j + start
                return (
                  <button key={a} aria-pressed={i === a} onClick={() => change(a)}>
                    {t.slice(11)}
                    <strong>{fmt(s.temperature_2m[a], ' °C')}</strong>
                    {fmt(s['wind_speed_' + height + 'm'][a], ' km/h')}
                    <br />
                    Raf. {fmt(s.wind_gusts_10m[a])}
                    <br />
                    Pluie {fmt(s.precipitation_probability[a], '%')}
                    <br />
                    {(drone || bmx) && !w.stale && condition(score(s, a, limits, height))}
                  </button>
                )
              })}
            </div>
            <Plot
              rows={s.time
                .slice(start, start + 24)
                .map((t, j) => ({
                  t: Date.parse(t + 'Z'),
                  values: {
                    '°C': s.temperature_2m[start + j] ?? NaN,
                    'Vent km/h': s['wind_speed_' + height + 'm'][start + j] ?? NaN,
                    'Pluie %': s.precipitation_probability[start + j] ?? NaN
                  }
                }))}
              utc
            />
            <h2>Sept jours</h2>
            <div className="ribbon">
              {w.daily.time.map((t, j) => (
                <button key={t} onClick={() => change(Math.max(0, s.time.indexOf(t + 'T12:00')))}>
                  {t.slice(5)}
                  <strong>
                    {fmt(w.daily.temperature_2m_min[j], '°')} /{' '}
                    {fmt(w.daily.temperature_2m_max[j], '°')}
                  </strong>
                  Pluie {fmt(w.daily.precipitation_probability_max[j], '%')}
                </button>
              ))}
            </div>
          </article>
          {drone && (
            <Solar date={s.time[i]?.slice(0, 10) ?? w.current.time.slice(0, 10)} w={w} p={place} />
          )}
          {mode === 'weather' && <Stations w={w} />}
        </>
      )}
      <article>
        <h2>{title} favoris</h2>
        {!spots.length && <p>Enregistrez le point sélectionné pour le retrouver ici.</p>}
        {spots.map((p) => (
          <div className="tools" key={id(p)}>
            <input
              aria-label="Nom du lieu"
              maxLength={100}
              value={p.name}
              onChange={(e) => update(p, { name: e.target.value })}
            />
            <input
              placeholder="Note"
              value={p.note ?? ''}
              onChange={(e) => update(p, { note: e.target.value })}
            />
            <button disabled={!p.name.trim()} onClick={() => select(p)}>
              Voir
            </button>
            <button onClick={() => save(spots.filter((x) => id(x) !== id(p)))}>Retirer</button>
          </div>
        ))}
        {spots.length > 0 && (
          <button
            onClick={async () =>
              compare(
                await Promise.all(
                  spots.slice(0, 8).map(async (p) => {
                    try {
                      const v = await unwrap(
                        window.nexus.studio({ op: 'forecast', place: p, compare: true })
                      )
                      return (
                        p.name +
                        ' · ' +
                        v.current.time +
                        ' · ' +
                        fmt(v.current.temperature_2m, ' °C') +
                        ' · vent ' +
                        fmt(v.current.wind_speed_10m, ' km/h') +
                        ' · rafales ' +
                        fmt(v.current.wind_gusts_10m, ' km/h') +
                        ' · pluie ' +
                        fmt(v.hourly.precipitation_probability[currentIndex(v)], '%') +
                        (v.stale ? ' · cache' : '')
                      )
                    } catch {
                      return p.name + ' · indisponible'
                    }
                  })
                )
              )
            }
          >
            Comparer les 8 premiers
          </button>
        )}
        {comparison.map((c, j) => (
          <p key={j}>{c}</p>
        ))}
      </article>
      {mode === 'weather' && <Annual p={place} key={id(place)} />}
      <p>
        Prévisions et archives{' '}
        <a target="_blank" rel="noreferrer" href="https://open-meteo.com/">
          Open-Meteo
        </a>{' '}
        · CC BY 4.0 · recherche IGN / GeoNames. Heures locales au lieu choisi, sauf radar et heure
        de récupération sur le PC.
      </p>
    </section>
  )
}
