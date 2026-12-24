import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { PageHeader } from '../components/page-header'
import { DeviceAlerts } from '../components/device-alerts'
import { useDeviceStore } from '../store/device-store'
import { useLinks } from '../hooks/use-links'
import { deviceMetricValues } from '../lib/telemetry'
import { useLocal } from '../lib/studio'
import { unwrap } from '../lib/api'
import { variables, type Rule } from '@shared/weather'
import type { Place } from '@shared/studio'
import type { Responses } from '@shared/actions'
export default function Rules() {
  const devices = useDeviceStore((s) => s.devices),
    [device, select] = useState(''),
    target = devices.find((d) => d.id === device) ?? devices[0]
  const links = useLinks().filter((l) => l.saved && l.transport === 'ble')
  const [place] = useLocal<Place>('place', { name: 'Paris', lat: 48.8566, lon: 2.3522 })
  const make = (): Rule => ({
    id: crypto.randomUUID(),
    enabled: true,
    place,
    key: 'precipitation_probability',
    below: false,
    threshold: 70,
    from: 0,
    until: 24,
    action: 'Windows',
    color: '#2277ff',
    target: ''
  })
  const [form, edit] = useState<Rule>(make),
    [data, set] = useState<Responses['rules']>({ events: [], rules: [] }),
    [notice, msg] = useState('')
  const change = (v: Partial<Rule>) => edit({ ...form, ...v })
  async function run(save?: Rule[]) {
    try {
      set(await unwrap(window.nexus.studio({ op: 'rules', save })))
      if (save) {
        edit(make())
        msg('Règles enregistrées.')
      }
    } catch (e) {
      msg(String(e))
    }
  }
  useEffect(() => {
    const read = () =>
      unwrap(window.nexus.studio({ op: 'rules' }))
        .then(set)
        .catch((e) => msg(String(e)))
    void read()
    const t = setInterval(read, 30000)
    return () => clearInterval(t)
  }, [])
  return (
    <div className="space-y-5">
      <PageHeader
        title="Automatisations"
        description="Si une condition se réalise, exécuter une action et garder une trace."
      />
      <section className="lab">
        <article>
          <h2>Si la prévision de l’heure atteint le seuil…</h2>
          <p>
            Lieu actif · {form.place.name} · <Link to="/weather">Changer de lieu dans Weather</Link>
          </p>
          <form
            className="tools"
            onSubmit={(e) => {
              e.preventDefault()
              void run([...data.rules.filter((r) => r.id !== form.id), form])
            }}
          >
            <select
              aria-label="Condition"
              value={form.key}
              onChange={(e) => change({ key: e.target.value as Rule['key'] })}
            >
              {(
                [
                  'precipitation_probability',
                  'precipitation',
                  'temperature_2m',
                  'wind_speed_10m',
                  'wind_gusts_10m'
                ] as Rule['key'][]
              ).map((k) => (
                <option key={k} value={k}>
                  {variables[k].join('')}
                </option>
              ))}
            </select>
            <select value={+form.below} onChange={(e) => change({ below: !!+e.target.value })}>
              <option value="0">≥</option>
              <option value="1">≤</option>
            </select>
            <input
              type="number"
              step="any"
              aria-label="Seuil"
              value={form.threshold}
              onChange={(e) => change({ threshold: +e.target.value })}
            />
            <label>
              De (h)
              <input
                type="number"
                min={0}
                max={23}
                value={form.from}
                onChange={(e) => change({ from: +e.target.value })}
              />
            </label>
            <label>
              À (h)
              <input
                type="number"
                min={0}
                max={24}
                value={form.until}
                onChange={(e) => change({ until: +e.target.value })}
              />
            </label>
            <label>
              Alors
              <select
                value={form.action}
                onChange={(e) => change({ action: e.target.value as Rule['action'] })}
              >
                {['Windows', 'Journal', 'Govee'].map((a) => (
                  <option key={a}>{a}</option>
                ))}
              </select>
            </label>
            {form.action === 'Govee' && (
              <>
                <select
                  required
                  value={form.target}
                  onChange={(e) => change({ target: e.target.value })}
                >
                  <option value="">Bandeau</option>
                  {links.map((l) => (
                    <option key={l.id}>{l.id}</option>
                  ))}
                </select>
                <input
                  type="color"
                  value={form.color}
                  onChange={(e) => change({ color: e.target.value })}
                />
              </>
            )}
            <button disabled={form.from === form.until}>
              {data.rules.some((r) => r.id === form.id) ? 'Modifier' : 'Créer la règle'}
            </button>
            <button type="button" onClick={() => edit(make())}>
              Nouveau
            </button>
          </form>
          <p>{notice}</p>
          {data.rules.map((r) => (
            <div key={r.id} className="tools">
              {r.place.name} · {variables[r.key][0]} {r.below ? '≤' : '≥'} {r.threshold} · {r.from}–
              {r.until} h → {r.action}
              <button onClick={() => edit(r)}>Éditer</button>
              <button
                onClick={() =>
                  run(data.rules.map((a) => (a.id === r.id ? { ...r, enabled: !r.enabled } : a)))
                }
              >
                {r.enabled ? 'Désactiver' : 'Activer'}
              </button>
              <button onClick={() => run(data.rules.filter((a) => a.id !== r.id))}>
                Supprimer
              </button>
            </div>
          ))}
          <details>
            <summary>Journal météo ({data.events.length})</summary>
            {data.events.map((s, i) => (
              <p key={i}>{s}</p>
            ))}
          </details>
        </article>
        <article>
          <h2>Si une mesure ou la connexion change…</h2>
          {target ? (
            <select value={target.id} onChange={(e) => select(e.target.value)}>
              {devices.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          ) : (
            <Link to="/devices">Ajouter un appareil MQTT ou série de projet</Link>
          )}
        </article>
      </section>
      {target && (
        <DeviceAlerts key={target.id} device={target} metrics={deviceMetricValues(target)} />
      )}
    </div>
  )
}
