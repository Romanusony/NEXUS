import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Boxes, Download, Pencil, Plus, Search, Trash2, Upload, X } from 'lucide-react'
import type { ProjectRecord } from '@shared/types/project'
import { PageHeader } from '../components/page-header'
import { ConfirmDialog } from '../components/confirm-dialog'
import { ProjectFormModal } from '../components/project-form-modal'
import { ProjectTypeManager } from '../components/project-type-manager'
import { Badge, Button, Card, EmptyState } from '../components/ui'
import { PROJECT_ICONS } from '../lib/project-icons'
import { formatRelativeTime } from '../lib/format'
import { useDeviceStore } from '../store/device-store'
import { useProjectStore } from '../store/project-store'

export function ProjectsPage(): React.JSX.Element {
  const projects = useProjectStore((state) => state.projects)
  const types = useProjectStore((state) => state.types)
  const loading = useProjectStore((state) => state.loading)
  const error = useProjectStore((state) => state.error)
  const load = useProjectStore((state) => state.load)
  const remove = useProjectStore((state) => state.remove)
  const exportProject = useProjectStore((state) => state.exportProject)
  const importProject = useProjectStore((state) => state.importProject)
  const loadDevices = useDeviceStore((state) => state.load)

  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<ProjectRecord | null>(null)
  const [createTypeId, setCreateTypeId] = useState<string | undefined>(undefined)
  const [deleting, setDeleting] = useState<ProjectRecord | null>(null)
  const [search, setSearch] = useState('')
  const [notice, setNotice] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    void load()
  }, [load])

  const typeNames = useMemo(() => new Map(types.map((type) => [type.id, type.name])), [types])

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase()
    if (query.length === 0) {
      return projects
    }
    return projects.filter((project) => {
      const typeName = typeNames.get(project.typeId) ?? ''
      return `${project.name} ${project.description} ${typeName}`.toLowerCase().includes(query)
    })
  }, [projects, search, typeNames])

  const openCreate = (typeId?: string): void => {
    setEditing(null)
    setCreateTypeId(typeId)
    setFormOpen(true)
  }

  const openEdit = (project: ProjectRecord): void => {
    setEditing(project)
    setCreateTypeId(undefined)
    setFormOpen(true)
  }

  const handleExport = async (project: ProjectRecord): Promise<void> => {
    setNotice(null)
    try {
      const result = await exportProject(project.id)
      if (result.exported && result.path) {
        setNotice(`Projet exporté vers ${result.path}`)
      }
    } catch {
      // L'erreur est déjà exposée par le store.
    }
  }

  const handleImport = async (): Promise<void> => {
    setBusy(true)
    setNotice(null)
    try {
      const result = await importProject()
      if (result.imported && result.project) {
        setNotice(`Projet « ${result.project.name} » importé.`)
        await loadDevices(true)
      }
    } catch {
      // L'erreur est déjà exposée par le store.
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Projets"
        description="Un projet regroupe un ou plusieurs appareils et leurs tableaux de bord."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="subtle" onClick={() => void handleImport()} disabled={busy}>
              <Upload size={15} />
              Importer
            </Button>
            <Button variant="primary" onClick={() => openCreate()}>
              <Plus size={15} />
              Nouveau projet
            </Button>
          </div>
        }
      />

      {error ? (
        <div className="rounded-lg border border-danger/30 bg-danger/10 px-4 py-3 text-xs text-danger">
          {error}
        </div>
      ) : null}

      {notice ? (
        <div className="flex items-start justify-between gap-3 rounded-lg border border-success/30 bg-success/10 px-4 py-3 text-xs break-all text-success">
          <span>{notice}</span>
          <button
            type="button"
            aria-label="Fermer le message"
            onClick={() => setNotice(null)}
            className="shrink-0 rounded p-0.5 hover:bg-success/10"
          >
            <X size={14} />
          </button>
        </div>
      ) : null}

      {projects.length > 0 ? (
        <div className="relative max-w-sm">
          <Search
            size={15}
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted"
          />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Rechercher un projet…"
            aria-label="Rechercher un projet"
            className="w-full rounded-lg border border-border bg-surface py-2 pr-3 pl-9 text-sm outline-none transition-colors placeholder:text-muted/70 focus:border-accent"
          />
        </div>
      ) : null}

      {loading && projects.length === 0 ? (
        <div className="grid gap-4 md:grid-cols-2">
          {[0, 1].map((index) => (
            <Card key={index} className="h-40 animate-pulse p-5">
              <div className="h-4 w-1/2 rounded bg-raised" />
              <div className="mt-3 h-3 w-3/4 rounded bg-raised" />
            </Card>
          ))}
        </div>
      ) : projects.length === 0 ? (
        <Card>
          <EmptyState
            icon={Boxes}
            title="Aucun projet pour l'instant"
            description="Créez un projet à partir d'un modèle (station météo, arrosage, éclairage…) ou importez un projet exporté depuis NEXUS."
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Button variant="primary" onClick={() => openCreate()}>
                  <Plus size={15} />
                  Créer le premier projet
                </Button>
                <Button variant="subtle" onClick={() => void handleImport()} disabled={busy}>
                  <Upload size={15} />
                  Importer un fichier
                </Button>
              </div>
            }
          />
        </Card>
      ) : filtered.length === 0 ? (
        <Card>
          <EmptyState
            icon={Search}
            title="Aucun projet ne correspond"
            description={`Aucun projet ne contient « ${search.trim()} ».`}
            action={
              <Button variant="subtle" onClick={() => setSearch('')}>
                Effacer la recherche
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filtered.map((project) => {
            const Icon = PROJECT_ICONS[project.icon]
            return (
              <Card key={project.id} className="flex flex-col p-5">
                <div className="flex items-start gap-3">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent">
                    <Icon size={19} strokeWidth={1.8} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <Link
                      to={`/projects/${project.id}`}
                      className="block truncate text-sm font-semibold transition-colors hover:text-accent"
                    >
                      {project.name}
                    </Link>
                    <p className="mt-0.5 text-[11px] text-muted">
                      {typeNames.get(project.typeId) ?? project.typeId}
                    </p>
                  </div>
                  <Badge tone={project.deviceCount > 0 ? 'accent' : 'neutral'}>
                    {project.deviceCount} appareil{project.deviceCount > 1 ? 's' : ''}
                  </Badge>
                </div>

                <p className="mt-3 line-clamp-2 min-h-8 text-xs leading-relaxed text-muted">
                  {project.description || 'Aucune description.'}
                </p>

                <div className="mt-4 flex items-center justify-between gap-2 border-t border-border pt-3">
                  <span className="text-[11px] text-muted">
                    Modifié {formatRelativeTime(project.updatedAt)}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      aria-label={`Exporter ${project.name}`}
                      title="Exporter"
                      onClick={() => void handleExport(project)}
                      className="rounded-lg p-2 text-muted transition-colors hover:bg-raised hover:text-text"
                    >
                      <Download size={15} />
                    </button>
                    <button
                      type="button"
                      aria-label={`Modifier ${project.name}`}
                      title="Modifier"
                      onClick={() => openEdit(project)}
                      className="rounded-lg p-2 text-muted transition-colors hover:bg-raised hover:text-text"
                    >
                      <Pencil size={15} />
                    </button>
                    <button
                      type="button"
                      aria-label={`Supprimer ${project.name}`}
                      title="Supprimer"
                      onClick={() => setDeleting(project)}
                      className="rounded-lg p-2 text-muted transition-colors hover:bg-danger/10 hover:text-danger"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              </Card>
            )
          })}
        </div>
      )}

      {types.length > 0 ? (
        <div>
          <h2 className="text-sm font-semibold">Modèles disponibles</h2>
          <p className="mt-1 text-xs text-muted">
            Types déclaratifs installés localement. Cliquez sur un modèle pour créer un projet.
          </p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {types.map((type) => {
              const Icon = PROJECT_ICONS[type.icon]
              return (
                <button
                  key={type.id}
                  type="button"
                  onClick={() => openCreate(type.id)}
                  className="flex items-start gap-3 rounded-xl border border-border bg-surface p-4 text-left transition-colors hover:border-accent"
                >
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-raised text-accent">
                    <Icon size={17} strokeWidth={1.8} />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-xs font-medium">{type.name}</span>
                    <span className="mt-0.5 block text-[11px] leading-relaxed text-muted">
                      {type.description}
                    </span>
                    <span className="mt-1 block text-[10px] text-muted">
                      {type.metrics.length} métrique(s) · {type.widgets.length} widget(s)
                    </span>
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      ) : null}

      <ProjectTypeManager />

      <ProjectFormModal
        open={formOpen}
        project={editing}
        initialTypeId={createTypeId}
        onClose={() => {
          setFormOpen(false)
          setEditing(null)
          setCreateTypeId(undefined)
        }}
      />

      <ConfirmDialog
        open={deleting !== null}
        title="Supprimer ce projet ?"
        description={
          deleting
            ? `Le projet « ${deleting.name} » sera supprimé. Ses appareils ne seront pas supprimés : ils deviendront non rattachés.`
            : ''
        }
        onClose={() => setDeleting(null)}
        onConfirm={async () => {
          if (deleting) {
            await remove(deleting.id)
            await loadDevices(true)
          }
        }}
      />
    </div>
  )
}
