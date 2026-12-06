import { Activity, Cpu, Database, HardDrive, MemoryStick, RefreshCw, Timer } from 'lucide-react'
import { useEffect, useState } from 'react'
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

export function DiagnosticsPage(): React.JSX.Element {
  const { data, error, loading, refresh } = useDiagnostics(3000)
  const [brokerUrl, setBrokerUrl] = useState('mqtt://127.0.0.1:1883')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [configured, setConfigured] = useState(false)
  const [mqttError, setMqttError] = useState<string | null>(null)
  const [mqttBusy, setMqttBusy] = useState(false)

  useEffect(() => {
    void window.nexus.mqtt.getSettings().then((result) => {
      if (!result.ok) return
      setBrokerUrl(result.data.brokerUrl)
      setUsername(result.data.username)
      setConfigured(result.data.configured)
    })
  }, [])

  const configureMqtt = async (): Promise<void> => {
    setMqttError(null)
    setMqttBusy(true)
    try {
      const result = await window.nexus.mqtt.configure({ brokerUrl, username, password })
      if (!result.ok) throw new Error(result.error.message)
      setConfigured(true)
      setPassword('')
      await refresh()
    } catch (cause) {
      setMqttError(cause instanceof Error ? cause.message : 'Impossible de configurer MQTT.')
    } finally {
      setMqttBusy(false)
    }
  }

  const disconnectMqtt = async (): Promise<void> => {
    setMqttBusy(true)
    setMqttError(null)
    try {
      const result = await window.nexus.mqtt.disconnect()
      if (!result.ok) throw new Error(result.error.message)
      setConfigured(false)
      setPassword('')
      await refresh()
    } catch (cause) {
      setMqttError(cause instanceof Error ? cause.message : 'Impossible d’arrêter MQTT.')
    } finally {
      setMqttBusy(false)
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
            description="Connexion centralisée depuis le processus principal. Les identifiants sont chiffrés avec Windows."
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
            {mqttError ? <p className="text-xs text-danger">{mqttError}</p> : null}
            <p className="text-xs leading-relaxed text-muted">
              Si l’adresse est locale et que le port est libre, NEXUS démarre Mosquitto avec
              authentification, un fichier de mots de passe et des ACL. Il écoute sur localhost et
              les adresses IPv4 privées détectées. NEXUS ne modifie pas le pare-feu Windows.
            </p>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1.5 text-xs text-muted">
                Adresse du broker
                <input
                  value={brokerUrl}
                  onChange={(event) => setBrokerUrl(event.target.value)}
                  placeholder="mqtt://127.0.0.1:1883"
                  className="w-full rounded-lg border border-border bg-raised px-3 py-2 text-text outline-none focus:border-accent"
                />
              </label>
              <label className="space-y-1.5 text-xs text-muted">
                Nom d’utilisateur MQTT
                <input
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                  autoComplete="username"
                  className="w-full rounded-lg border border-border bg-raised px-3 py-2 text-text outline-none focus:border-accent"
                />
              </label>
              <label className="space-y-1.5 text-xs text-muted sm:col-span-2">
                Mot de passe MQTT{' '}
                {configured ? '(saisis-le à nouveau pour modifier les identifiants)' : ''}
                <input
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete="new-password"
                  className="w-full rounded-lg border border-border bg-raised px-3 py-2 text-text outline-none focus:border-accent"
                />
              </label>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button
                variant="primary"
                onClick={() => void configureMqtt()}
                disabled={mqttBusy || !brokerUrl || !username || !password}
              >
                {mqttBusy ? 'Connexion…' : 'Enregistrer et connecter'}
              </Button>
              {configured ? (
                <Button onClick={() => void disconnectMqtt()} disabled={mqttBusy}>
                  Déconnecter et effacer les identifiants
                </Button>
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
    </div>
  )
}
