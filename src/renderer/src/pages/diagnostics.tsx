import {
  Activity,
  Check,
  Copy,
  Cpu,
  Database,
  Eye,
  EyeOff,
  HardDrive,
  MemoryStick,
  RefreshCw,
  Timer
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import type { MqttDeviceAccess } from '@shared/types/ipc'
import { PageHeader } from '../components/page-header'
import { Badge, Button, Card, CardHeader, StatCard } from '../components/ui'
import { useDiagnostics } from '../hooks/use-diagnostics'
import { formatBytes, formatPercent, formatTime, formatUptime } from '../lib/format'

function processLabel(type: string): string {
  switch (type) {
    case 'Browser':
      return 'Interface'
    case 'Tab':
      return 'Onglet'
    case 'GPU':
      return 'GPU'
    case 'Utility':
      return 'Utilitaire'
    default:
      return type
  }
}

function AccessField({
  label,
  value,
  copied,
  onCopy,
  secret = false
}: {
  label: string
  value: string
  copied: boolean
  onCopy: (value: string) => void
  secret?: boolean
}): React.JSX.Element {
  const [revealed, setRevealed] = useState(false)
  return (
    <div className="rounded-lg border border-border bg-raised/40 px-3 py-2.5">
      <p className="text-[11px] text-muted">{label}</p>
      <div className="mt-1 flex items-center gap-2">
        <code className="min-w-0 flex-1 break-all font-mono text-xs text-primary">
          {secret && !revealed ? '••••••••••••••••' : value}
        </code>
        {secret ? (
          <button
            type="button"
            aria-label={revealed ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
            title={revealed ? 'Masquer' : 'Afficher'}
            onClick={() => setRevealed((current) => !current)}
            className="rounded p-1 text-muted hover:bg-raised hover:text-text"
          >
            {revealed ? <EyeOff size={13} /> : <Eye size={13} />}
          </button>
        ) : null}
        <button
          type="button"
          aria-label={`Copier ${label}`}
          title="Copier"
          onClick={() => onCopy(value)}
          className="rounded p-1 text-muted hover:bg-raised hover:text-accent"
        >
          {copied ? <Check size={13} className="text-success" /> : <Copy size={13} />}
        </button>
      </div>
    </div>
  )
}

export function DiagnosticsPage(): React.JSX.Element {
  const { data, error, loading, refresh } = useDiagnostics(3000)
  const [access, setAccess] = useState<MqttDeviceAccess | null>(null)
  const [accessError, setAccessError] = useState<string | null>(null)
  const [accessLoading, setAccessLoading] = useState(false)
  const [copied, setCopied] = useState<string | null>(null)
  const [wledHost, setWledHost] = useState('192.168.1.')
  const [wledColor, setWledColor] = useState('#22D3EE')
  const [wledBrightness, setWledBrightness] = useState(180)
  const [wledMessage, setWledMessage] = useState('')

  const setWled = async (input: { on?: boolean; brightness?: number; color?: string }): Promise<void> => {
    const result = await window.nexus.wled.setState({ host: wledHost, ...input })
    setWledMessage(result.ok ? 'Commande envoyée à WLED.' : result.error.message)
  }

  const loadAccess = useCallback(async (): Promise<void> => {
    setAccessLoading(true)
    setAccessError(null)
    try {
      const result = await window.nexus.mqtt.getDeviceAccess()
      if (!result.ok) throw new Error(result.error.message)
      setAccess(result.data)
    } catch (cause) {
      setAccess(null)
      setAccessError(
        cause instanceof Error ? cause.message : 'Impossible de lire les identifiants partagés.'
      )
    } finally {
      setAccessLoading(false)
    }
  }, [])

  const copy = (key: string, value: string): void => {
    void window.nexus.clipboard
      .writeText(value)
      .then((result) => {
        if (!result.ok) {
          setCopied(null)
          return
        }
        setCopied(key)
        setTimeout(() => setCopied((current) => (current === key ? null : current)), 1500)
      })
      .catch(() => setCopied(null))
  }

  useEffect(() => {
    if (data?.mqttStatus !== 'connected') return
    let active = true
    void window.nexus.mqtt
      .getDeviceAccess()
      .then((result) => {
        if (!active) return
        if (result.ok) {
          setAccess(result.data)
          setAccessError(null)
        } else {
          setAccess(null)
          setAccessError(result.error.message)
        }
      })
      .catch((cause: unknown) => {
        if (!active) return
        setAccess(null)
        setAccessError(
          cause instanceof Error ? cause.message : 'Impossible de lire les identifiants partagés.'
        )
      })
    return () => {
      active = false
    }
  }, [data?.mqttStatus])

  const disconnectMqtt = async (): Promise<void> => {
    try {
      const result = await window.nexus.mqtt.disconnect()
      if (!result.ok) throw new Error(result.error.message)
      setAccess(null)
      setAccessError(null)
      await refresh()
    } catch (cause) {
      setAccessError(cause instanceof Error ? cause.message : "Impossible d'arreter MQTT.")
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Diagnostics"
        description="Mesures réelles du processus NEXUS. Actualisation automatique toutes les 3 secondes."
        action={
          <Button variant="subtle" onClick={() => void refresh()} disabled={loading}>
            <RefreshCw size={14} className={loading ? 'animate-spin' : undefined} />
            Actualiser
          </Button>
        }
      />

      <Card>
        <CardHeader title="Contrôle WLED" description="Contrôle local d’un ESP32 exécutant WLED via son API HTTP." />
        <div className="flex flex-wrap items-end gap-3 p-4">
          <label className="text-xs text-muted">Adresse IP<input value={wledHost} onChange={(e) => setWledHost(e.target.value)} placeholder="192.168.1.40" className="mt-1 block rounded border border-border bg-raised px-2 py-1.5 text-text" /></label>
          <Button onClick={() => void setWled({ on: true })}>Allumer</Button>
          <Button onClick={() => void setWled({ on: false })}>Éteindre</Button>
          <label className="text-xs text-muted">Couleur<input aria-label="Couleur WLED" type="color" value={wledColor} onChange={(e) => setWledColor(e.target.value)} className="ml-2 h-8 w-12 align-middle" /></label>
          <Button variant="subtle" onClick={() => void setWled({ color: wledColor })}>Appliquer</Button>
          <label className="text-xs text-muted">Luminosité {wledBrightness}<input aria-label="Luminosité WLED" type="range" min="0" max="255" value={wledBrightness} onChange={(e) => setWledBrightness(Number(e.target.value))} onMouseUp={() => void setWled({ brightness: wledBrightness })} /></label>
          {wledMessage ? <span role="status" className="text-xs text-muted">{wledMessage}</span> : null}
        </div>
      </Card>

      {error ? (
        <div className="rounded-lg border border-danger/30 bg-danger/10 px-4 py-3 text-xs text-danger">
          {error}
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Temps de fonctionnement"
          value={data ? formatUptime(data.uptimeSeconds) : '—'}
          hint="Processus principal"
          icon={Timer}
        />
        <StatCard
          label="Processeur"
          value={data ? formatPercent(data.cpuPercent) : '—'}
          hint="Processus principal"
          icon={Cpu}
          tone="neutral"
        />
        <StatCard
          label="Mémoire privée"
          value={data ? formatBytes(data.memory.privateBytes) : '—'}
          hint={data ? `${formatBytes(data.memory.workingSetBytes)} au total` : '—'}
          icon={MemoryStick}
          tone="success"
        />
        <StatCard
          label="Base SQLite"
          value={data ? formatBytes(data.databaseSizeBytes) : '—'}
          hint="Fichiers base, WAL et SHM"
          icon={Database}
          tone="accent"
        />
      </div>

      <Card>
        <CardHeader
          title="Processus Electron"
          description="Répartition de la charge entre l'interface, le GPU et les utilitaires."
          action={
            <Badge tone="accent">
              <Activity size={12} />
              {data ? formatTime(data.timestamp) : '—'}
            </Badge>
          }
        />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-xs">
            <thead className="text-[11px] tracking-wide text-muted uppercase">
              <tr className="border-b border-border">
                <th className="px-5 py-3 font-medium">Processus</th>
                <th className="px-5 py-3 font-medium">PID</th>
                <th className="px-5 py-3 text-right font-medium">CPU</th>
                <th className="px-5 py-3 text-right font-medium">Mémoire privée</th>
                <th className="px-5 py-3 text-right font-medium">Mémoire totale</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {data?.processes.length ? (
                data.processes.map((process) => (
                  <tr key={`${process.pid}-${process.type}`}>
                    <td className="px-5 py-3 font-medium">{processLabel(process.type)}</td>
                    <td className="px-5 py-3 text-muted">{process.pid}</td>
                    <td className="px-5 py-3 text-right">{formatPercent(process.cpuPercent)}</td>
                    <td className="px-5 py-3 text-right">{formatBytes(process.privateBytes)}</td>
                    <td className="px-5 py-3 text-right text-muted">
                      {formatBytes(process.workingSetBytes)}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={5} className="px-5 py-8 text-center text-muted">
                    Chargement des mesures…
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Stockage local" description="Emplacement des données NEXUS." />
          <div className="flex items-start gap-3 px-5 py-4">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-raised text-muted">
              <HardDrive size={17} strokeWidth={1.8} />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-medium">Base de données</p>
              <p className="mt-1 break-all font-mono text-[11px] leading-relaxed text-muted">
                {data?.databasePath ?? '—'}
              </p>
            </div>
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Broker MQTT"
            description="Etat du broker local et diagnostics reseau. La configuration se fait dans Parametres."
          />
          <div className="space-y-4 px-5 py-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                tone={
                  data?.mqttStatus === 'connected'
                    ? 'success'
                    : data?.mqttStatus === 'error'
                      ? 'danger'
                      : 'neutral'
                }
              >
                {data?.mqttStatus === 'connected'
                  ? 'Connecté'
                  : data?.mqttStatus === 'connecting'
                    ? 'Connexion…'
                    : data?.mqttStatus === 'reconnecting'
                      ? 'Reconnexion…'
                      : data?.mqttStatus === 'error'
                        ? 'Erreur'
                        : data?.mqttStatus === 'not-configured'
                          ? 'Non configuré'
                          : 'Déconnecté'}
              </Badge>
              <Badge tone={data?.mqtt.brokerInstalled ? 'success' : 'warning'}>
                {data?.mqtt.brokerInstalled ? 'Mosquitto détecté' : 'Mosquitto introuvable'}
              </Badge>
              <Badge tone={data?.mqtt.brokerManaged ? 'accent' : 'neutral'}>
                {data?.mqtt.brokerManaged ? 'Géré par NEXUS' : 'Broker externe ou arrêté'}
              </Badge>
              <span className="text-xs text-muted">
                {data?.mqtt.receivedMessages ?? 0} messages · {data?.mqtt.rejectedMessages ?? 0}{' '}
                rejetés
              </span>
            </div>

            {data?.mqtt.lastError ? (
              <p className="text-xs text-danger">{data.mqtt.lastError}</p>
            ) : null}
            {accessError ? <p className="text-xs text-danger">{accessError}</p> : null}
            <p className="text-xs leading-relaxed text-muted">
              La configuration du broker et le compte MQTT des appareils se gerent dans <span className="text-text">Parametres</span>. Cette page affiche le diagnostic reseau.
            </p>
            <div className="flex flex-wrap gap-2">
              {data?.mqttStatus === 'connected' || data?.mqttStatus === 'connecting' || data?.mqttStatus === 'reconnecting' ? (
                <Button onClick={() => void disconnectMqtt()}>Deconnecter</Button>
              ) : null}
            </div>

            <div className="border-t border-border pt-3">
              <p className="text-xs font-medium">Abonnements actifs</p>
              {data?.mqtt.subscriptions.length ? (
                <ul className="mt-2 grid gap-1 font-mono text-[11px] text-muted sm:grid-cols-2">
                  {data.mqtt.subscriptions.map((topic) => (
                    <li key={topic}>{topic}</li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1 text-xs text-muted">
                  Ils apparaîtront après la connexion au broker.
                </p>
              )}
              {data?.mqtt.lastMessageAt ? (
                <p className="mt-2 text-[11px] text-muted">
                  Dernier message : {formatTime(data.mqtt.lastMessageAt)}
                </p>
              ) : null}
            </div>
          </div>
        </Card>
      </div>

      <Card>
        <CardHeader
          title="Compte MQTT partage des ESP32"
          description="Identifiants partages (lecture). La configuration se fait dans Parametres."
          action={
            <Button variant="subtle" onClick={() => void loadAccess()} disabled={accessLoading}>
              <RefreshCw size={14} className={accessLoading ? 'animate-spin' : undefined} />
              Actualiser
            </Button>
          }
        />
        <div className="space-y-3 px-5 py-4">
          {data?.mqttStatus !== 'connected' ? (
            <p className="text-xs text-muted">Connecte NEXUS au broker (Parametres) pour afficher le compte partage.</p>
          ) : access ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <AccessField label="Adresse du broker" value={`mqtt://${access.host}:${access.port}`} copied={copied === 'host'} onCopy={(value) => copy('host', value)} />
              <AccessField label="Nom d'utilisateur" value={access.username} copied={copied === 'user'} onCopy={(value) => copy('user', value)} />
              <AccessField label="Mot de passe" value={access.password} secret copied={copied === 'pass'} onCopy={(value) => copy('pass', value)} />
              <p className="self-end text-[11px] text-muted">ClientId unique par appareil (ex. station-meteo-01).</p>
            </div>
          ) : (
            <p className="text-xs text-muted">Chargement du compte partage...</p>
          )}
        </div>
      </Card>
    </div>
  )
}
