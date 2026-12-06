import { useEffect, useMemo, useState } from 'react'
import { Cpu, Plus, Radar, Search, ShieldCheck, Wifi } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import type { DeviceRecord } from '@shared/types/project'
import type { DiscoveryCandidate } from '@shared/types/ipc'
import { PageHeader } from '../components/page-header'
import { ConfirmDialog } from '../components/confirm-dialog'
import { DeviceFormModal } from '../components/device-form-modal'
import { DeviceList } from '../components/device-list'
import { Badge, Button, Card, CardHeader, EmptyState } from '../components/ui'
import { useDeviceStore } from '../store/device-store'
import { useProjectStore } from '../store/project-store'

export function DevicesPage(): React.JSX.Element {
  const navigate = useNavigate()
  const devices = useDeviceStore((state) => state.devices)
  const loading = useDeviceStore((state) => state.loading)
  const error = useDeviceStore((state) => state.error)
  const loadDevices = useDeviceStore((state) => state.load)
  const applyMqttUpdate = useDeviceStore((state) => state.applyMqttUpdate)
  const removeDevice = useDeviceStore((state) => state.remove)
  const createDevice = useDeviceStore((state) => state.create)

  const projects = useProjectStore((state) => state.projects)
  const loadProjects = useProjectStore((state) => state.load)

  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<DeviceRecord | null>(null)
  const [deleting, setDeleting] = useState<DeviceRecord | null>(null)
  const [search, setSearch] = useState('')
  const [projectFilter, setProjectFilter] = useState('all')
  const [discovery, setDiscovery] = useState<{ candidates: DiscoveryCandidate[]; error: string | null }>({ candidates: [], error: null })
  const [pairingProject, setPairingProject] = useState('')
  const [pairingId, setPairingId] = useState<string | null>(null)
  const [pairingError, setPairingError] = useState<string | null>(null)

  useEffect(() => {
    void loadDevices()
    void loadProjects()
  }, [loadDevices, loadProjects])

  useEffect(() => window.nexus.mqtt.onDeviceUpdate(applyMqttUpdate), [applyMqttUpdate])

  useEffect(() => {
    let active = true
    void window.nexus.discovery.getCandidates().then((result) => {
      if (active && result.ok) setDiscovery(result.data)
    })
    const unsubscribe = window.nexus.discovery.onCandidates(setDiscovery)
    return () => {
      active = false
      unsubscribe()
    }
  }, [])

  const pairCandidate = async (candidate: DiscoveryCandidate): Promise<void> => {
    setPairingId(candidate.mqttClientId)
    setPairingError(null)
    try {
      await createDevice({
        name: candidate.name,
        projectId: pairingProject || null,
        transport: 'mqtt',
        mqttClientId: candidate.mqttClientId,
        serialPort: '',
        serialBaud: 115200,
        ip: candidate.ip ?? '',
        mac: '',
        model: candidate.model ?? '',
        firmware: candidate.firmware ?? ''
      })
      setDiscovery((current) => ({
        ...current,
        candidates: current.candidates.filter((item) => item.mqttClientId !== candidate.mqttClientId)
      }))
    } catch (cause) {
      setPairingError(cause instanceof Error ? cause.message : 'Impossible d’ajouter cet appareil.')
    } finally {
      setPairingId(null)
    }
  }

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase()
    return devices.filter((device) => {
      if (projectFilter === 'none' && device.projectId !== null) {
        return false
      }
      if (
        projectFilter !== 'all' &&
        projectFilter !== 'none' &&
        device.projectId !== projectFilter
      ) {
        return false
      }
      if (query.length === 0) {
        return true
      }
      return `${device.name} ${device.mqttClientId} ${device.ip ?? ''} ${device.model ?? ''}`
        .toLowerCase()
        .includes(query)
    })
  }, [devices, projectFilter, search])

  const openCreate = (): void => {
    setEditing(null)
    setFormOpen(true)
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Appareils"
        description="Appareils locaux et état de présence mis à jour à la réception des messages MQTT."
        action={
          <Button variant="primary" onClick={openCreate}>
            <Plus size={15} />
            Ajouter un appareil
          </Button>
        }
      />

      {error ? (
        <div className="rounded-lg border border-danger/30 bg-danger/10 px-4 py-3 text-xs text-danger">
          {error}
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="p-4">
          <div className="flex items-center gap-2 text-sm font-medium">
            <Radar size={16} className="text-accent" />
            Découverte mDNS
          </div>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            Recherche locale des annonces <code className="font-mono">_nexus._tcp</code>. La découverte aide à identifier un appareil ; sa connexion MQTT le crée automatiquement.
          </p>
          <Badge tone={discovery.error ? 'warning' : 'success'}>{discovery.error ? 'Indisponible' : `${discovery.candidates.length} trouvé(s)`}</Badge>
        </Card>
        <Card className="p-4">
          <div className="flex items-center gap-2 text-sm font-medium">
            <Wifi size={16} className="text-accent" />
            Réseau local
          </div>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            Aucune exposition sur Internet. Tout passe par le broker local.
          </p>
          <Badge tone="success">Local uniquement</Badge>
        </Card>
        <Card className="p-4">
          <div className="flex items-center gap-2 text-sm font-medium">
            <ShieldCheck size={16} className="text-accent" />
            Compte partagé
          </div>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            Un compte MQTT commun pour tous les ESP32, avec des ACL par clientId.
          </p>
          <Badge tone="neutral">Voir Diagnostics</Badge>
        </Card>
      </div>

      {discovery.candidates.length > 0 ? (
        <Card>
          <CardHeader title="Appareils découverts" description="Vérifiez l’identifiant puis associez un appareil à un projet. La découverte seule ne crée aucun accès MQTT." />
          <div className="space-y-3 px-5 py-4">
            <label className="flex max-w-sm flex-col gap-1 text-xs text-muted">
              Projet à associer
              <select value={pairingProject} onChange={(event) => setPairingProject(event.target.value)} className="rounded-lg border border-border bg-bg px-2.5 py-2 text-xs text-primary">
                <option value="">Aucun projet</option>
                {projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
              </select>
            </label>
            {pairingError ? <p className="text-xs text-danger">{pairingError}</p> : null}
            {discovery.candidates.map((candidate) => (
              <div key={candidate.mqttClientId} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-raised/50 px-3 py-2.5">
                <div>
                  <p className="text-xs font-medium">{candidate.name}</p>
                  <p className="mt-0.5 font-mono text-[11px] text-muted">{candidate.mqttClientId} · {candidate.ip ?? 'IP indisponible'} · {candidate.model ?? candidate.type}</p>
                </div>
                <Button disabled={pairingId !== null || devices.some((device) => device.mqttClientId === candidate.mqttClientId)} onClick={() => void pairCandidate(candidate)}>
                  {pairingId === candidate.mqttClientId
                    ? 'Ajout…'
                    : devices.some((device) => device.mqttClientId === candidate.mqttClientId)
                      ? 'Déjà ajouté'
                      : 'Associer cet appareil'}
                </Button>
              </div>
            ))}
          </div>
        </Card>
      ) : null}

      <Card>
        <CardHeader
          title={`Appareils enregistrés (${devices.length})`}
          description="Chaque appareil possède un identifiant MQTT unique utilisé dans les topics."
          action={
            devices.length > 0 ? (
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search
                    size={14}
                    className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-muted"
                  />
                  <input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Rechercher…"
                    aria-label="Rechercher un appareil"
                    className="w-48 rounded-lg border border-border bg-bg py-1.5 pr-2.5 pl-8 text-xs outline-none transition-colors placeholder:text-muted/70 focus:border-accent"
                  />
                </div>
                <select
                  value={projectFilter}
                  onChange={(event) => setProjectFilter(event.target.value)}
                  aria-label="Filtrer par projet"
                  className="rounded-lg border border-border bg-bg px-2.5 py-1.5 text-xs outline-none transition-colors focus:border-accent"
                >
                  <option value="all">Tous les projets</option>
                  <option value="none">Sans projet</option>
                  {projects.map((project) => (
                    <option key={project.id} value={project.id}>
                      {project.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : null
          }
        />

        {loading && devices.length === 0 ? (
          <p className="px-5 py-6 text-xs text-muted">Chargement des appareils…</p>
        ) : devices.length === 0 ? (
          <EmptyState
            icon={Cpu}
            title="Aucun appareil enregistré"
            description="Les annonces _nexus._tcp apparaîtront ici lorsqu’un appareil est visible sur le réseau. Vous pouvez aussi ajouter un appareil manuellement."
            action={
              <Button variant="primary" onClick={openCreate}>
                <Plus size={15} />
                Ajouter un appareil
              </Button>
            }
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={Search}
            title="Aucun appareil ne correspond"
            description="Ajustez la recherche ou le filtre de projet."
            action={
              <Button
                variant="subtle"
                onClick={() => {
                  setSearch('')
                  setProjectFilter('all')
                }}
              >
                Réinitialiser les filtres
              </Button>
            }
          />
        ) : (
          <DeviceList
            devices={filtered}
            showProject
            onOpen={(device) => navigate(`/devices/${device.id}`)}
            onEdit={(device) => {
              setEditing(device)
              setFormOpen(true)
            }}
            onDelete={(device) => setDeleting(device)}
          />
        )}
      </Card>

      <DeviceFormModal
        open={formOpen}
        device={editing}
        onSaved={() => void loadProjects(true)}
        onClose={() => {
          setFormOpen(false)
          setEditing(null)
        }}
      />

      <ConfirmDialog
        open={deleting !== null}
        title="Supprimer cet appareil ?"
        description={
          deleting
            ? `L'appareil « ${deleting.name} » (${deleting.mqttClientId}) sera définitivement supprimé de NEXUS.`
            : ''
        }
        onClose={() => setDeleting(null)}
        onConfirm={async () => {
          if (deleting) {
            await removeDevice(deleting.id)
            await loadProjects(true)
          }
        }}
      />
    </div>
  )
}
