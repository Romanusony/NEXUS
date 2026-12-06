import { useEffect, useState } from 'react'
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
import { Link, useNavigate } from 'react-router-dom'
import { PageHeader } from '../components/page-header'
import { Badge, Button, Card, CardHeader, EmptyState, StatCard } from '../components/ui'
import { useAppInfo } from '../hooks/use-app-info'
import { useDiagnostics } from '../hooks/use-diagnostics'
import { formatBytes, formatDate, formatRelativeTime, formatUptime } from '../lib/format'
import { PROJECT_ICONS } from '../lib/project-icons'
import { useDeviceStore } from '../store/device-store'
import { useProjectStore } from '../store/project-store'

const steps: Array<{ title: string; description: string; done: boolean }> = [
  {
    title: 'Socle applicatif',
    description: 'Fenêtre, thèmes, stockage local et diagnostics opérationnels.',
    done: true
  },
  {
    title: 'Projets et appareils',
    description: 'Types de projets, CRUD local, import et export de projets.',
    done: true
  },
  {
    title: 'Broker MQTT local',
    description: 'Connexion unique à Mosquitto, authentification et ACL par appareil.',
    done: false
  },
  {
    title: 'Premier projet connecté',
    description: 'Connecter un ESP32 et recevoir les premières mesures en direct.',
    done: false
  }
]

export function DashboardPage(): React.JSX.Element {
  const navigate = useNavigate()
  const { info } = useAppInfo()
  const { data: diagnostics } = useDiagnostics()
  const [today] = useState(() => formatDate(Date.now()))

  const projects = useProjectStore((state) => state.projects)
  const types = useProjectStore((state) => state.types)
  const loadProjects = useProjectStore((state) => state.load)
  const devices = useDeviceStore((state) => state.devices)
  const loadDevices = useDeviceStore((state) => state.load)

  useEffect(() => {
    void loadProjects()
    void loadDevices()
  }, [loadProjects, loadDevices])

  const typeNames = new Map(types.map((type) => [type.id, type.name]))
  const attachedDevices = devices.filter((device) => device.projectId !== null).length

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

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard
          label="Version"
          value={info ? `v${info.version}` : '—'}
          hint={info ? `Electron ${info.versions.electron}` : 'Chargement…'}
          icon={Sparkles}
        />
        <StatCard
          label="Projets"
          value={String(projects.length)}
          hint={projects.length === 0 ? 'Aucun projet créé' : 'Stockés dans SQLite'}
          icon={Boxes}
        />
        <StatCard
          label="Appareils"
          value={String(devices.length)}
          hint={
            devices.length === 0
              ? 'Aucun appareil enregistré'
              : `${attachedDevices} rattaché(s) à un projet`
          }
          icon={Cpu}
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

      <div className="grid gap-4 xl:grid-cols-[1.3fr_1fr]">
        <Card className="flex flex-col">
          <CardHeader
            title="Projets récents"
            description="Vos projets locaux et leur nombre d'appareils rattachés."
            action={
              <Link
                to="/projects"
                className="text-xs font-medium text-accent transition-opacity hover:opacity-80"
              >
                Tout voir
              </Link>
            }
          />
          {projects.length === 0 ? (
            <EmptyState
              icon={Boxes}
              title="Aucun projet pour l'instant"
              description="Commencez par créer une station météo ou un autre projet à partir d'un modèle."
              action={
                <Button variant="primary" onClick={() => navigate('/projects')}>
                  Créer un projet
                </Button>
              }
            />
          ) : (
            <ul className="divide-y divide-border">
              {projects.slice(0, 4).map((project) => {
                const Icon = PROJECT_ICONS[project.icon]
                const deviceCount = devices.filter(
                  (device) => device.projectId === project.id
                ).length
                return (
                  <li key={project.id}>
                    <Link
                      to={`/projects/${project.id}`}
                      className="flex items-center gap-3 px-5 py-3.5 transition-colors hover:bg-raised/40"
                    >
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent">
                        <Icon size={17} strokeWidth={1.8} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{project.name}</span>
                        <span className="block text-[11px] text-muted">
                          {typeNames.get(project.typeId) ?? project.typeId} · modifié{' '}
                          {formatRelativeTime(project.updatedAt)}
                        </span>
                      </span>
                      <Badge tone="neutral">
                        {deviceCount} appareil{deviceCount > 1 ? 's' : ''}
                      </Badge>
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader
            title="Mise en route"
            description="Les étapes pour arriver à un projet connecté de bout en bout."
          />
          <ol className="divide-y divide-border">
            {steps.map((step, index) => (
              <li key={step.title} className="flex items-start gap-4 px-5 py-3.5">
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
