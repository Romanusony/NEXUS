import { Activity, Cpu, Database, HardDrive, MemoryStick, RefreshCw, Timer } from 'lucide-react'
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
          <CardHeader title="Broker MQTT" description="État de la connexion locale." />
          <div className="px-5 py-4">
            <Badge tone={data?.mqttStatus === 'connected' ? 'success' : 'neutral'}>
              {data?.mqttStatus === 'connected' ? 'Connecté' : 'Non configuré'}
            </Badge>
            <p className="mt-2 text-xs leading-relaxed text-muted">
              La connexion à Mosquitto sera activée à l'étape suivante. Le broker écoute
              actuellement uniquement en local, sur le port 1883.
            </p>
          </div>
        </Card>
      </div>
    </div>
  )
}
