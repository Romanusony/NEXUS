import { useEffect, useState } from 'react'
import { useLinks, statusLabel } from '../hooks/use-links'
import { GoveeControl } from './govee-control'
import { unwrap } from '../lib/api'
export function Compact() {
  const links = useLinks()
  const [summary, set] = useState(''),
    [events, show] = useState<string[]>([])
  useEffect(() => {
    const update = () => {
      if (document.hidden) return
      void unwrap(window.nexus.studio({ op: 'summary' }))
        .then(set)
        .catch(() => set('Météo indisponible'))
      void unwrap(window.nexus.alerts.listEvents({ activeOnly: true, limit: 5 }))
        .then((e) => show(e.map((v) => v.metricKey + ' · ' + v.value)))
        .catch(console.error)
    }
    update()
    const id = setInterval(update, 10000)
    document.addEventListener('visibilitychange', update)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', update)
    }
  }, [])
  return (
    <div className="space-y-2 p-2 text-xs">
      <p>{summary}</p>
      {events.map((v, i) => (
        <p key={i} className="text-warning">
          Alerte · {v}
        </p>
      ))}
      {links
        .filter((l) => l.saved)
        .map((l) =>
          l.transport === 'ble' ? (
            <GoveeControl key={l.id} link={l} compact />
          ) : (
            <p key={l.id}>
              {l.model} · {l.id} · {statusLabel[l.status]}{' '}
              {l.values?.temperature != null ? l.values.temperature + ' °C' : ''}
            </p>
          )
        )}
    </div>
  )
}
