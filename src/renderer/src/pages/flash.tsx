import { useEffect, useState } from 'react'
import { PageHeader } from '../components/page-header'
import { unwrap } from '../lib/api'
import type { FlashStatus, RequestOf } from '@shared/actions'
export default function Flash() {
  const [state, set] = useState<FlashStatus>({ log: [], busy: false, progress: 0 }),
    [port, choose] = useState(''),
    [ip, host] = useState(''),
    [token, secret] = useState(''),
    [ports, list] = useState<string[]>([]),
    [error, fail] = useState('')
  function refresh() {
    void unwrap(window.nexus.devices.serialPorts())
      .then((r) => list(r.map((p) => p.path)))
      .catch((e) => fail(String(e)))
  }
  async function run(cmd: RequestOf<'flash'>['cmd']) {
    try {
      if (cmd !== 'status') {
        fail('')
        set((s) => ({ ...s, busy: true }))
      }
      const data = await unwrap(
        window.nexus.studio({
          op: 'flash',
          cmd,
          port: port || undefined,
          ticket: state.ticket,
          ...(cmd === 'ota' ? { ip, token } : {})
        })
      )
      set(data)
    } catch (e) {
      fail(String(e))
      set((s) => ({ ...s, busy: false }))
    }
  }
  useEffect(() => {
    refresh()
    let live = true
    const status = () =>
      unwrap(window.nexus.studio({ op: 'flash', cmd: 'status' }))
        .then((r) => {
          if (live) set(r)
        })
        .catch((e) => fail(String(e)))
    void status()
    const timer = setInterval(status, 700)
    return () => {
      live = false
      clearInterval(timer)
    }
  }, [])
  return (
    <section className="lab">
      <PageHeader
        title="Firmware ESP32"
        description="Application ESP-IDF .bin uniquement. Aucune écriture automatique."
      />
      <article>
        <fieldset disabled={state.busy}>
          <div className="tools">
            <button onClick={() => run('import')}>Importer un .bin</button>
            {state.file} {state.chip}
          </div>
          <h2>USB · partition factory</h2>
          <p>
            Fermez le moniteur série. L’identification peut redémarrer la carte. Python 3.13 x64 et
            esptool sont nécessaires. Table à 0x8000, application à 0x10000.
          </p>
          <div className="tools">
            <select value={port} onChange={(e) => choose(e.target.value)}>
              <option value="">Port COM</option>
              {ports.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
            <button onClick={refresh}>Actualiser</button>
            <button disabled={!port} onClick={() => run('probe')}>
              Identifier
            </button>
            <button disabled={!state.ticket || !port} onClick={() => run('usb')}>
              Flasher par USB…
            </button>
          </div>
          <h2>OTA · HTTPS local</h2>
          <p>Firmware NEXUS OTA et certificat de confiance requis.</p>
          <div className="tools">
            <input placeholder="IP privée" value={ip} onChange={(e) => host(e.target.value)} />
            <input
              type="password"
              placeholder="Jeton OTA"
              value={token}
              onChange={(e) => secret(e.target.value)}
            />
            <button disabled={!state.ticket || !ip || token.length < 12} onClick={() => run('ota')}>
              Mettre à jour…
            </button>
          </div>
        </fieldset>
      </article>
      {error && <p role="alert">{error}</p>}
      <article>
        <progress
          className="w-full"
          max="100"
          value={state.busy && !state.progress ? undefined : state.progress}
        />
        <pre className="whitespace-pre-wrap break-all">{state.log.join('\n')}</pre>
      </article>
    </section>
  )
}
