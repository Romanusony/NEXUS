import { useEffect, useState } from 'react'
import { useDeviceStore } from '../store/device-store'
import { Console } from '../components/scope'
import { identifyUSB } from '@shared/studio'
import { RefreshCw } from 'lucide-react'
import { PadEditor } from '../components/pad-editor'
import type { Link, LinkRequest } from '@shared/schemas/links'
import type { SerialPortInfo } from '@shared/types/ipc'
import { request, statusLabel, useLinks } from '../hooks/use-links'
import { Badge, Button, Card, CardHeader } from '../components/ui'
import { PageHeader } from '../components/page-header'
import { errorMessage, unwrap } from '../lib/api'
const field = 'rounded-lg border border-border bg-bg px-3 py-2 text-xs'
export function UsbMonitor({ link: l }: { link: Link }) {
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const run = (r: LinkRequest) => {
    setError('')
    void request(r).catch((cause) => setError(errorMessage(cause)))
  }
  const send = (value: string) => run({ op: 'send', id: l.id, value })
  const ready = l.status === 'ready'
  return (
    <Card>
      <CardHeader
        title={l.id + ' · ' + l.model}
        description={
          l.baud + ' bauds · ' + (l.retry ? 'Reconnexion automatique' : 'Connexion manuelle')
        }
        action={
          <div className="flex items-center gap-2">
            <Badge tone={ready ? 'success' : 'neutral'}>
              {l.status === 'connecting' ? 'Identification…' : statusLabel[l.status]}
            </Badge>
            {l.status !== 'offline' && (
              <Button onClick={() => run({ op: 'disconnect', id: l.id })}>Déconnecter</Button>
            )}
            {l.status === 'offline' && l.baud && (
              <Button onClick={() => run({ op: 'usb', id: l.id, baud: l.baud!, retry: false })}>
                Connecter
              </Button>
            )}
            {l.saved && <Button onClick={() => run({ op: 'forget', id: l.id })}>Oublier</Button>}
          </div>
        }
      />
      <div className="space-y-3 p-5 text-xs">
        {(error || l.error) && (
          <p className="text-danger" role="alert">
            {error || l.error}
          </p>
        )}
        {l.keys && (
          <p>
            {l.keys} touches ·{' '}
            {l.key
              ? 'Touche ' + l.key.index + (l.key.down ? ' pressée' : ' relâchée')
              : 'En attente'}
          </p>
        )}
        <fieldset
          disabled={!ready}
          className="flex flex-wrap items-center gap-2 disabled:opacity-50"
        >
          {l.capabilities.includes('ping') && !l.manifest && (
            <Button onClick={() => send('PING')}>PING</Button>
          )}
          {l.capabilities.includes('led') && !l.manifest && (
            <>
              {['Allumer', 'Éteindre', 'Inverser', 'Clignoter', 'Lire l’état'].map((name, i) => (
                <Button
                  key={name}
                  onClick={() => send(['ON', 'OFF', 'TOGGLE', 'BLINK', 'STATUS'][i])}
                >
                  {name}
                </Button>
              ))}
              <Badge tone={l.led ? 'success' : 'neutral'}>
                {l.led === undefined
                  ? 'LED non confirmée'
                  : (l.led ? 'LED allumée' : 'LED éteinte') + (l.blink ? ' · clignotement' : '')}
              </Badge>
            </>
          )}
        </fieldset>
        {l.manifest && <ManifestControls link={l} run={run} />}
        <h3 className="font-medium">Moniteur série · envoi → / réception ←</h3>
        <Console id={l.id} baud={l.baud} />
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            send(text)
            setText('')
          }}
        >
          <input
            className={field + ' flex-1'}
            placeholder="Commande ASCII · fin de ligne LF"
            aria-label="Commande série"
            maxLength={63}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <Button disabled={!ready || !text} type="submit">
            Envoyer
          </Button>
        </form>
      </div>
    </Card>
  )
}
function ManifestControls({ link, run }: { link: Link; run: (request: LinkRequest) => void }) {
  const manifest = link.manifest!
  return (
    <div className="space-y-3">
      <p className="text-muted">
        {manifest.id} · {manifest.projectType} · firmware {manifest.firmware}
      </p>
      {manifest.sensors.length > 0 && <p>Capteurs : {manifest.sensors.join(', ')}</p>}
      {manifest.metrics.length > 0 && (
        <dl className="grid gap-2 sm:grid-cols-2">
          {manifest.metrics.map((metric) => (
            <div className="rounded-lg border border-border p-3" key={metric.id}>
              <dt className="text-muted">{metric.label}</dt>
              <dd>{formatUsbValue(link.values?.[metric.id], metric.unit)}</dd>
            </div>
          ))}
        </dl>
      )}
      <fieldset disabled={link.status !== 'ready'} className="flex flex-wrap gap-2">
        {manifest.commands.map((command) => (
          <Button
            key={command.id}
            onClick={() =>
              run({ op: 'invoke', id: link.id, value: { type: 'command', id: command.id } })
            }
          >
            {command.label}
          </Button>
        ))}
      </fieldset>
      {manifest.settings.map((setting) => (
        <form
          key={setting.id}
          className="flex flex-wrap items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            const input = new FormData(event.currentTarget).get('value')
            if (typeof input !== 'string') return
            const value =
              setting.kind === 'boolean'
                ? input === 'true'
                : setting.kind === 'number'
                  ? Number(input)
                  : input
            run({ op: 'invoke', id: link.id, value: { type: 'setting', id: setting.id, value } })
          }}
        >
          <label className="grid gap-1">
            {setting.label}
            {setting.kind === 'boolean' ? (
              <select className={field} name="value">
                <option value="true">Activé</option>
                <option value="false">Désactivé</option>
              </select>
            ) : (
              <input
                className={field}
                name="value"
                type={setting.kind}
                step="any"
                maxLength={128}
                required
              />
            )}
          </label>
          <Button type="submit" disabled={link.status !== 'ready'}>
            Envoyer
          </Button>
        </form>
      ))}
    </div>
  )
}

export function formatUsbValue(value: string | number | boolean | null | undefined, unit: string) {
  if (value == null) return 'En attente de données'
  if (typeof value === 'boolean') return value ? 'Oui' : 'Non'
  return unit ? String(value) + ' ' + unit : String(value)
}

export default function UsbPage({ embedded = false }: { embedded?: boolean }) {
  const links = useLinks().filter((l) => l.transport === 'usb')
  const projects = useDeviceStore((s) => s.devices).filter(
    (d) => d.transport === 'serial' && d.serialPort
  )
  const [ports, setPorts] = useState<SerialPortInfo[]>([])
  const [port, setPort] = useState('')
  const [baud, setBaud] = useState('115200')
  const [retry, setRetry] = useState(false)
  const [error, setError] = useState('')
  function refresh() {
    void unwrap(window.nexus.devices.serialPorts())
      .then(setPorts)
      .catch((e) => setError(errorMessage(e)))
  }
  useEffect(() => {
    refresh()
    const timer = setInterval(refresh, 8000)
    return () => clearInterval(timer)
  }, [])
  function run(r: LinkRequest) {
    setError('')
    void request(r).catch((e) => setError(errorMessage(e)))
  }
  return (
    <div className="space-y-5">
      {!embedded && (
        <PageHeader
          title="Série & GPIO"
          description="Identification et moniteur série"
          action={
            <Button onClick={refresh}>
              <RefreshCw size={14} />
              Actualiser
            </Button>
          }
        />
      )}
      <Card>
        <CardHeader
          title="Liaison série"
          description="Sélectionnez le port et le débit du firmware. Fermez le moniteur Arduino IDE avant de connecter."
          action={embedded && <Button onClick={refresh}>Actualiser</Button>}
        />
        <div className="flex flex-wrap items-end gap-4 p-5 text-xs">
          <label className="grid gap-2">
            Port COM
            <select className={field} value={port} onChange={(e) => setPort(e.target.value)}>
              <option value="">Choisir un port</option>
              {ports.map((p) => (
                <option key={p.path} value={p.path}>
                  {p.path} · {identifyUSB(p)} · {p.vendorId}:{p.productId} {p.serialNumber}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-2">
            Débit (bauds)
            <input
              type="number"
              min={300}
              max={2000000}
              className={field + ' w-32'}
              value={baud}
              onChange={(e) => setBaud(e.target.value)}
            />
          </label>
          <label className="flex items-center gap-2 py-2">
            <input type="checkbox" checked={retry} onChange={(e) => setRetry(e.target.checked)} />
            Reconnexion automatique
          </label>
          <Button
            variant="primary"
            disabled={
              !ports.some((p) => p.path === port) ||
              projects.some((d) => d.serialPort === port) ||
              links.some((l) => l.id === port && ['connecting', 'ready'].includes(l.status))
            }
            onClick={() => run({ op: 'usb', id: port, baud: Number(baud), retry })}
          >
            Connecter
          </Button>
        </div>
        {!ports.length && <p className="px-5 pb-4 text-xs text-muted">Aucun port COM détecté.</p>}
      </Card>
      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}
      {!embedded &&
        projects.map((d) => (
          <Card key={d.id}>
            <div className="lab p-4">
              <div className="tools">
                <h2>
                  {d.name} · {d.serialPort} · {d.serialBaud} bauds · {d.status}
                </h2>
                {[true, false].map((paused) => (
                  <button
                    key={String(paused)}
                    onClick={() =>
                      unwrap(window.nexus.studio({ op: 'pausePort', id: d.serialPort!, paused }))
                        .then(() => setError(''))
                        .catch((e) => setError(String(e)))
                    }
                  >
                    {paused ? 'Libérer le port' : 'Reconnecter'}
                  </button>
                ))}
              </div>
              <Console id={d.serialPort!} baud={d.serialBaud ?? 115200} />
              <form
                className="tools"
                onSubmit={(e) => {
                  e.preventDefault()
                  run({
                    op: 'send',
                    id: d.serialPort!,
                    value: String(new FormData(e.currentTarget).get('cmd'))
                  })
                  e.currentTarget.reset()
                }}
              >
                <input name="cmd" required maxLength={63} placeholder="Commande ASCII" />
                <button>Envoyer</button>
              </form>
            </div>
          </Card>
        ))}
      {!embedded &&
        links
          .filter((l) => !projects.some((d) => d.serialPort === l.id) || l.status === 'ready')
          .map((l) => <UsbMonitor key={l.id} link={l} />)}
      <PadEditor links={links} />
    </div>
  )
}
