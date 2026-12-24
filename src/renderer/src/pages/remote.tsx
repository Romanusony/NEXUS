import { useEffect, useState } from 'react'
import type { RemoteStatus, RequestOf } from '@shared/actions'
import { unwrap } from '../lib/api'
import { PageHeader } from '../components/page-header'
export default function RemotePage() {
  const [state, set] = useState<RemoteStatus>({ addresses: [], phones: [] }),
    [ip, choose] = useState(''),
    [error, fail] = useState(''),
    [busy, wait] = useState(false)
  async function run(cmd: RequestOf<'remote'>['cmd'], id?: string) {
    wait(true)
    fail('')
    try {
      set(await unwrap(window.nexus.studio({ op: 'remote', cmd, id })))
    } catch (e) {
      fail(String(e))
    } finally {
      wait(false)
    }
  }
  useEffect(() => {
    const t = setTimeout(() => void run('status'), 0)
    return () => clearTimeout(t)
  }, [])
  useEffect(() => {
    if (state.qr) {
      const timer = setTimeout(() => void run('status'), 120000)
      return () => clearTimeout(timer)
    }
  }, [state.qr])
  return (
    <section className="lab">
      <PageHeader
        title="NEXUS Remote"
        description="Accès temporaire depuis un réseau Wi-Fi privé de confiance."
      />
      <article>
        <h2>{state.url ?? 'Accès désactivé'}</h2>
        <p>
          Le service HTTPS partage les mesures, le dernier bulletin et les commandes Govee ou LED
          USB compatibles. L’arrêt du serveur révoque tous les téléphones. Aucune redirection de
          port sur le routeur.
        </p>
        <fieldset disabled={busy} className="tools">
          {!state.url ? (
            <>
              <select
                aria-label="Adresse locale"
                value={ip}
                onChange={(e) => choose(e.target.value)}
              >
                <option value="">Interface privée</option>
                {state.addresses.map((a) => (
                  <option key={a}>{a}</option>
                ))}
              </select>
              <button disabled={!ip} onClick={() => run('start', ip)}>
                Activer
              </button>
            </>
          ) : (
            <>
              <button onClick={() => run('pair')}>Associer un iPhone</button>
              <button onClick={() => run('stop')}>Arrêter</button>
            </>
          )}
          <button onClick={() => run('status')}>Actualiser</button>
        </fieldset>
        {error && <p role="alert">{error}</p>}
        {state.fingerprint && (
          <p className="break-all">
            Certificat local auto-signé. Vérifiez son empreinte SHA-256 avant de transmettre le
            code. En cas de doute, annulez. {state.fingerprint}
          </p>
        )}
        {state.qr && (
          <>
            <img src={state.qr} alt="Code d’association à usage unique" />
            <p>Scannez en privé dans les deux minutes. Actualisez après association.</p>
          </>
        )}
        {state.phones.map((p) => (
          <div key={p.id} className="tools">
            {p.name} · {p.id.slice(0, 6)}
            <button onClick={() => run('revoke', p.id)}>Révoquer</button>
          </div>
        ))}
      </article>
    </section>
  )
}
