import { useState } from 'react'
import {
  ArrowRight,
  Boxes,
  Cpu,
  Database,
  HardDrive,
  MemoryStick,
  RadioTower,
  Server,
  Sparkles
} from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { PageHeader } from '../components/page-header'
import { Badge, Button, Card, CardHeader, EmptyState, StatCard } from '../components/ui'
import { useAppInfo } from '../hooks/use-app-info'
import { useDiagnostics } from '../hooks/use-diagnostics'
import { formatBytes, formatDate, formatUptime } from '../lib/format'

const steps: Array<{ title: string; description: string; done: boolean }> = [
  {
    title: 'Socle applicatif',
    description: 'Fenêtre, thèmes, stockage local et diagnostics opérationnels.',
    done: true
  },
  {
    title: 'Broker MQTT local',
    description: 'Connexion unique à Mosquitto, authentification et ACL par appareil.',
    done: false
  },
  {
    title: 'Premier projet',
    description: 'Créer une station météo et connecter un ESP32 sur le réseau local.',
    done: false
  }
]

export function DashboardPage(): React.JSX.Element {
  const navigate = useNavigate()
  const { info } = useAppInfo()
  const { data: diagnostics } = useDiagnostics()
  const [today] = useState(() => formatDate(Date.now()))

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tableau de bord"
        description={`${today} — tout est local, rien ne quitte votre réseau.`}
        action={
          <Button variant="primary" onClick={() => navigate('/projects')}>
            Créer un projet
            <ArrowRight size={15} />
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Version"
          value={info ? `v${info.version}` : '—'}
          hint={info ? `Electron ${info.versions.electron}` : 'Chargement…'}
          icon={Sparkles}
        />
        <StatCard
          label="Broker MQTT"
          value="Non configuré"
          hint="Mosquitto local · port 1883"
          icon={RadioTower}
          tone="warning"
        />
        <StatCard
          label="Base de données"
          value={diagnostics ? formatBytes(diagnostics.databaseSizeBytes) : '—'}
          hint="SQLite · stockage local"
          icon={Database}
          tone="neutral"
        />
        <StatCard
          label="Mémoire"
          value={diagnostics ? formatBytes(diagnostics.memory.privateBytes) : '—'}
          hint={
            diagnostics ? `Processus actif depuis ${formatUptime(diagnostics.uptimeSeconds)}` : '—'
          }
          icon={MemoryStick}
          tone="success"
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader
            title="Mise en route"
            description="Les étapes pour transformer le socle en station météo fonctionnelle."
          />
          <ol className="divide-y divide-border">
            {steps.map((step, index) => (
              <li key={step.title} className="flex items-start gap-4 px-5 py-4">
                <span
                  className={`mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                    step.done ? 'bg-success/10 text-success' : 'bg-raised text-muted'
                  }`}
                >
                  {index + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-medium">{step.title}</p>
                    <Badge tone={step.done ? 'success' : 'neutral'}>
                      {step.done ? 'Terminé' : 'À venir'}
                    </Badge>
                  </div>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted">{step.description}</p>
                </div>
              </li>
            ))}
          </ol>
        </Card>

        <Card className="flex flex-col">
          <CardHeader title="Activité récente" description="Événements, mesures et commandes." />
          <EmptyState
            icon={Boxes}
            title="Aucune activité"
            description="Les événements apparaîtront ici dès qu'un appareil sera connecté au broker local."
          />
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="p-5">
          <span className="flex size-10 items-center justify-center rounded-lg bg-accent-soft text-accent">
            <Cpu size={19} strokeWidth={1.8} />
          </span>
          <h2 className="mt-3 text-sm font-semibold">Appareils ESP32</h2>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            Découverte mDNS et ajout manuel par adresse IP, sans cloud ni compte externe.
          </p>
        </Card>
        <Card className="p-5">
          <span className="flex size-10 items-center justify-center rounded-lg bg-accent-soft text-accent">
            <Server size={19} strokeWidth={1.8} />
          </span>
          <h2 className="mt-3 text-sm font-semibold">Broker maîtrisé</h2>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            NEXUS démarre et surveille Mosquitto en tant que processus enfant, avec ACL dédiées.
          </p>
        </Card>
        <Card className="p-5">
          <span className="flex size-10 items-center justify-center rounded-lg bg-accent-soft text-accent">
            <HardDrive size={19} strokeWidth={1.8} />
          </span>
          <h2 className="mt-3 text-sm font-semibold">Données locales</h2>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            Historique SQLite, rétention configurable, export et sauvegarde sans service tiers.
          </p>
        </Card>
      </div>
    </div>
  )
}
