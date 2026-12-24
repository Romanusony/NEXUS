import { useState } from 'react'
import { Link } from 'react-router-dom'
import { PageHeader } from '../components/page-header'
import { GoveeControl } from '../components/govee-control'
import { useDeviceStore } from '../store/device-store'
import { useSettingsStore } from '../store/settings-store'
import { useLinks, statusLabel, request } from '../hooks/use-links'
import { useLocal } from '../lib/studio'
interface Room {
  id: string
  title: string
  x: number
  y: number
  w: number
  h: number
  devices: string[]
}
export default function Home() {
  const [rooms, save] = useLocal<Room[]>('rooms', []),
    [error, fail] = useState(''),
    [names] = useLocal<Record<string, string>>('names', {})
  const devices = useDeviceStore((s) => s.devices),
    links = useLinks().filter((l) => l.saved),
    strips = useSettingsStore((s) => s.settings?.wledStrips ?? [])
  const options = [
    ...devices.map((d) => ({ id: d.id, name: d.name })),
    ...links.map((l) => ({ id: l.id, name: names[l.id] || l.model + ' · ' + l.id })),
    ...strips
  ]
  const update = (r: Room, patch: Partial<Room>) =>
    save((old) => old.map((a) => (a.id === r.id ? { ...a, ...patch } : a)))
  function drag(e: React.PointerEvent, r: Room, resize = false) {
    const { clientX, clientY } = e,
      el = e.currentTarget as HTMLElement
    el.setPointerCapture(e.pointerId)
    el.onpointermove = (event) => {
      const dx = event.clientX - clientX,
        dy = event.clientY - clientY
      update(
        r,
        resize
          ? { w: Math.max(260, Math.min(900, r.w + dx)), h: Math.max(175, Math.min(900, r.h + dy)) }
          : { x: Math.max(0, r.x + dx), y: Math.max(0, r.y + dy) }
      )
    }
    el.onlostpointercapture = () => {
      el.onpointermove = null
    }
  }
  return (
    <section className="lab">
      <PageHeader
        title="Plan de maison"
        description="Glissez la barre d’une pièce pour la déplacer et son coin pour la redimensionner. Sauvegarde locale automatique."
      />
      <div className="tools">
        <button
          onClick={() =>
            save([
              ...rooms,
              {
                id: crypto.randomUUID(),
                title: 'Pièce ' + (rooms.length + 1),
                x: (rooms.length % 3) * 300,
                y: Math.floor(rooms.length / 3) * 235,
                w: 285,
                h: 220,
                devices: []
              }
            ])
          }
        >
          Ajouter une pièce
        </button>
        <Link to="/devices">Ajouter un appareil</Link>
        {error}
      </div>
      <div className="floor">
        <div
          style={{
            position: 'relative',
            minWidth: Math.max(880, ...rooms.map((r) => r.x + r.w + 10)),
            minHeight: Math.max(520, ...rooms.map((r) => r.y + r.h + 10))
          }}
        >
          {!rooms.length && (
            <p>Ajoutez votre première pièce pour y placer les appareils enregistrés.</p>
          )}
          {rooms.map((r) => (
            <div
              key={r.id}
              className="room"
              style={{ left: r.x, top: r.y, width: r.w, height: r.h }}
            >
              <div className="grab" onPointerDown={(e) => drag(e, r)}>
                ⠿ Déplacer
              </div>
              <div className="overflow-auto p-3">
                <div className="tools">
                  <input
                    className="min-w-0 flex-1"
                    aria-label="Pièce"
                    value={r.title}
                    onChange={(e) => update(r, { title: e.target.value })}
                  />
                  <button
                    title="Supprimer la pièce"
                    onClick={() => {
                      if (confirm('Supprimer cette pièce ?'))
                        save(rooms.filter((a) => a.id !== r.id))
                    }}
                  >
                    ×
                  </button>
                </div>
                <select
                  aria-label="Associer"
                  value=""
                  onChange={(e) => {
                    const id = e.target.value
                    save(
                      rooms.map((a) => ({
                        ...a,
                        devices:
                          a.id === r.id ? [...a.devices, id] : a.devices.filter((d) => d !== id)
                      }))
                    )
                  }}
                >
                  <option value="" disabled>
                    Associer un appareil
                  </option>
                  {options
                    .filter((d) => !r.devices.includes(d.id))
                    .map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                </select>
                {r.devices.map((id) => {
                  const l = links.find((d) => d.id === id),
                    d = devices.find((d) => d.id === id),
                    s = strips.find((d) => d.id === id)
                  return (
                    <div key={id}>
                      <div className="tools">
                        {d ? (
                          <Link to={'/devices/' + id}>
                            {d.name} · {d.status}
                          </Link>
                        ) : s ? (
                          <Link to="/wled">{s.name} · état WLED</Link>
                        ) : l ? (
                          (names[id] || l.model) + ' · ' + statusLabel[l.status]
                        ) : (
                          'Absent'
                        )}
                        <button
                          onClick={() => update(r, { devices: r.devices.filter((a) => a !== id) })}
                        >
                          Retirer
                        </button>
                      </div>
                      {l?.transport === 'ble' && <GoveeControl link={l} compact />}
                      {l?.transport === 'usb' &&
                        l.status === 'ready' &&
                        l.capabilities.includes('led') &&
                        !l.manifest &&
                        ['ON', 'OFF'].map((value) => (
                          <button
                            key={value}
                            onClick={() =>
                              request({ op: 'send', id, value }).catch((e) => fail(String(e)))
                            }
                          >
                            {value}
                          </button>
                        ))}
                    </div>
                  )
                })}
              </div>
              <div className="grip" onPointerDown={(e) => drag(e, r, true)}>
                ◢
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
