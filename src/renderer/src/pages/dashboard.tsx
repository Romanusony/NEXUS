import { useEffect, useState } from 'react'
import {
  Activity,
  ArrowRight,
  Boxes,
  Cpu,
  Database,
  HardDrive,
  Link2,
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
import { DEVICE_STATUS_LABELS, DEVICE_STATUS_TONES } from '../lib/device-status'
import { formatBytes, formatDate, formatRelativeTime, formatUptime } from '../lib/format'
import { PROJECT_ICONS } from '../lib/project-icons'
import { deviceMetricValues, telemetryValues } from '../lib/telemetry'
import { useDeviceStore } from '../store/device-store'
import { useProjectStore } from '../store/project-store'

type MqttStatus = 'not-configured' | 'disconnected' | 'connecting' | 'connected' | 'reconnecting' | 'error'

const MQTT_STATUS_LABELS: Record<MqttStatus, string> = {
  'not-configured': 'Non configuré',
  disconnected: 'Déconnecté',
  connecting: 'Connexion…',
  connected: 'Connecté',
  reconnecting: 'Reconnexion…',
  error: 'Erreur'
}

function mqttTone(status: MqttStatus | undefined) {
  if (status === 'connected') return 'success' as const
  if (status === 'error') return 'danger' as const
  return 'warning' as const
}

export function DashboardPage(): React.JSX.Element {
  const navigate = useNavigate()
  const { info } = useAppInfo()
  const { data: diagnostics } = useDiagnostics(5000)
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
  const unassignedDevices = devices.length - attachedDevices
  const onlineDevices = devices.filter((device) => device.status === 'online').length
  const liveMetricCount = devices.reduce(
    (total, device) => total + Object.keys(telemetryValues(device)).length,
    0
  )
  const mqttStatus = diagnostics?.mqttStatus
  const brokerLabel = MQTT_STATUS_LABELS[mqttStatus ?? 'not-configured']
  const lastMessageAt = diagnostics?.mqtt.lastMessageAt ?? null

  const steps: Array<{ title: string; description: string; done: boolean }> = [
    {
      title: 'NEXUS démarré',
      description: 'Interface, stockage SQLite et diagnostics locaux opérationnels.',
      done: true
    },
    {
      title: 'Broker MQTT local',
      description: 'Connexion unique à Mosquitto, compte partagé et ACL par clientId.',
      done: mqttStatus === 'connected'
    },
    {
      title: 'Premier ESP32 reconnu',
      description: 'Un appareil autorisé publie et apparaît automatiquement, sans projet à choisir.',
      done: devices.length > 0
    },
    {
      title: 'Données en direct',
      description: 'Les dernières mesures reçues sont visibles sur ce tableau de bord.',
      done: liveMetricCount > 0
    }
  ]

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
          label="Appareils"
          value={String(devices.length)}
          hint={
            devices.length === 0
              ? 'Aucun appareil détecté'
              : `${onlineDevices} en ligne · ${unassignedDevices} sans projet`
          }
          icon={Cpu}
          tone={onlineDevices > 0 ? 'success' : 'neutral'}
        />
        <StatCard
          label="Mesures reçues"
          value={String(liveMetricCount)}
          hint={
            lastMessageAt
              ? `Dernier message ${formatRelativeTime(lastMessageAt)}`
              : 'En attente de télémétrie'
          }
          icon={Activity}
          tone={liveMetricCount > 0 ? 'success' : 'neutral'}
        />
        <StatCard
          label="Broker MQTT"
          value={brokerLabel}
          hint={
            mqttStatus === 'connected'
              ? `${diagnostics?.mqtt.receivedMessages ?? 0} messages reçus`
              : 'À configurer dans Diagnostics'
          }
          icon={RadioTower}
          tone={mqttTone(mqttStatus)}
        />
        <StatCard
          label="Projets"
          value={String(projects.length)}
          hint={projects.length === 0 ? 'Aucun projet créé' : `${attachedDevices} appareil(s) rattaché(s)`}
          icon={Boxes}
          tone="neutral"
        />
        <StatCard
          label="Base de données"
          value={diagnostics ? formatBytes(diagnostics.databaseSizeBytes) : '—'}
          hint="SQLite · stockage local"
          icon={Database}
          tone="neutral"
        />
      </div>

      <Card>
        <CardHeader
          title="Appareils en direct"
          description="Toutes les données reçues par MQTT, que l’appareil soit rattaché à un projet ou non."
          action={
            <Link
              to="/devices"
              className="text-xs font-medium text-accent transition-opacity hover:opacity-80"
            >
              Gérer les appareils
            </Link>
          }
        />
        {devices.length === 0 ? (
          <EmptyState
            icon={Cpu}
            title="Aucun appareil détecté"
            description="Dès qu’un ESP32 autorisé publie sur le broker local, il est reconnu automatiquement et ses mesures apparaissent ici."
            action={
              <Button variant="primary" onClick={() => navigate('/diagnostics')}>
                Configurer le broker
                <ArrowRight size={15} />
              </Button>
            }
          />
        ) : (
          <div className="grid gap-3 px-5 py-4 lg:grid-cols-2">
            {devices.map((device) => {
              const metrics = deviceMetricValues(device)
              return (
                <Link
                  key={device.id}
                  to={`/devices/${device.id}`}
                  className="group block rounded-xl border border-border bg-raised/30 p-4 transition-colors hover:border-accent/50 hover:bg-raised/50"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent">
                          <Cpu size={15} strokeWidth={1.8} />
                        </span>
                        <p className="truncate text-sm font-medium">{device.name}</p>
                      </div>
                      <p className="mt-1 truncate text-[11px] text-muted">
                        <code className="font-mono">{device.mqttClientId}</code>
                        {' · '}
                        {device.projectName ?? 'Non associé à un projet'}
                      </p>
                    </div>
                    <Badge tone={DEVICE_STATUS_TONES[device.status]}>
                      {DEVICE_STATUS_LABELS[device.status]}
                    </Badge>
                  </div>

                  <p className="mt-2 text-[11px] text-muted">
                    {device.lastSeenAt
                      ? `Dernière communication ${formatRelativeTime(device.lastSeenAt)}`
                      : 'Aucune communication reçue'}
                  </p>

                  {metrics.length === 0 ? (
                    <p className="mt-3 rounded-lg border border-dashed border-border px-3 py-3 text-center text-xs text-muted">
                      En attente de télémétrie…
                    </p>
                  ) : (
                    <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                      {metrics.map((metric) => (
                        <div
                          key={metric.key}
                          className="rounded-lg border border-border bg-surface px-2.5 py-2"
                        >
                          <p className="truncate text-[10px] text-muted">{metric.label}</p>
                          <p className="mt-0.5 text-sm font-semibold tabular-nums text-primary">
                            {metric.value === null ? '—' : metric.value.toFixed(metric.precision)}
                            {metric.value !== null && metric.unit ? (
                              <span className="ml-1 text-[10px] font-medium text-muted">
                                {metric.unit}
                              </span>
                            ) : null}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}

                  <p className="mt-3 flex items-center justify-end gap-1 text-[11px] font-medium text-accent">
                    Gérer l’appareil
                    <ArrowRight
                      size={12}
                      className="transition-transform group-hover:translate-x-0.5"
                    />
                  </p>
                </Link>
              )
            })}
          </div>
        )}
      </Card>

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
              description="Un projet regroupe des appareils et active une fiche détaillée. Il reste optionnel : les données arrivent déjà sur le tableau de bord."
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
            description="L’état réel de la chaîne NEXUS jusqu’aux données en direct."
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
                      {step.done ? 'Terminé' : 'À faire'}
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
            <Link2 size={19} strokeWidth={1.8} />
          </span>
          <h2 className="mt-3 text-sm font-semibold">Reconnaissance automatique</h2>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            Un appareil MQTT autorisé est créé dès son premier message, sans projet ni sélection
            manuelle.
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

      <p className="text-[11px] text-muted">
        Processus actif depuis {diagnostics ? formatUptime(diagnostics.uptimeSeconds) : '—'} ·{' '}
        {formatBytes(diagnostics?.memory.privateBytes ?? 0)} de mémoire privée ·{' '}
        <MemoryStick size={11} className="inline" /> aucune donnée envoyée sur Internet.
      </p>
    </div>
  )
}
