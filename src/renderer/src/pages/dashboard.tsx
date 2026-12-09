import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { GridLayout, noCompactor, useContainerWidth, type Layout } from 'react-grid-layout'
import {
  ArrowRight,
  Check,
  Copy,
  LayoutDashboard,
  Pencil,
  PictureInPicture2,
  Plus,
  RotateCcw,
  Save,
  Settings2,
  Trash2,
  X
} from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { PageHeader } from '../components/page-header'
import { Button, Card, EmptyState } from '../components/ui'
import { ConfirmDialog } from '../components/confirm-dialog'
import { MissingWidget } from '../components/dashboard-widgets'
import { WIDGET_REGISTRY } from '../components/widget-registry'
import { WidgetEditor } from '../components/widget-editor'
import { useDiagnostics } from '../hooks/use-diagnostics'
import { useDeviceStore } from '../store/device-store'
import { useProjectStore } from '../store/project-store'
import { useDashboardStore } from '../store/dashboard-store'
import type {
  DashboardLayoutItem,
  DashboardWidgetConfig,
  DashboardWidgetType
} from '@shared/types/dashboard'
import { formatDate } from '../lib/format'

/**
 * Placement libre : les widgets restent exactement là où ils sont déposés.
 * `preventCollision` empêche react-grid-layout de pousser les autres widgets
 * (ce qui provoquait des décalages en cascade vers la gauche).
 */
const FREE_COMPACTOR = { ...noCompactor, preventCollision: true }

function nextId(): string {
  return `w-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
}

function nextRow(layout: DashboardLayoutItem[]): number {
  return layout.reduce((max, item) => Math.max(max, item.y + item.h), 0)
}

function mergeLayout(rgl: Layout, current: DashboardLayoutItem[]): DashboardLayoutItem[] {
  const byId = new Map(current.map((item) => [item.i, item]))
  let changed = rgl.length !== current.length
  const merged = rgl.map((item) => {
    const existing = byId.get(item.i)
    if (existing) {
      if (
        existing.x === item.x &&
        existing.y === item.y &&
        existing.w === item.w &&
        existing.h === item.h
      ) {
        return existing
      }
      changed = true
      return { ...existing, x: item.x, y: item.y, w: item.w, h: item.h }
    }
    changed = true
    return {
      i: item.i,
      x: item.x,
      y: item.y,
      w: item.w,
      h: item.h,
      type: 'stat-devices',
      config: {}
    } as DashboardLayoutItem
  })
  return changed ? merged : current
}

interface EditorState {
  key: string
  mode: 'add' | 'edit'
  itemId?: string
  type: DashboardWidgetType
  config?: DashboardWidgetConfig
}

export function DashboardPage(): React.JSX.Element {
  const navigate = useNavigate()
  const { width, containerRef, mounted } = useContainerWidth()
  const { data: diagnostics } = useDiagnostics(5000)
  const [today] = useState(() => formatDate(Date.now()))

  const projects = useProjectStore((s) => s.projects)
  const loadProjects = useProjectStore((s) => s.load)
  const devices = useDeviceStore((s) => s.devices)
  const loadDevices = useDeviceStore((s) => s.load)

  const dashboards = useDashboardStore((s) => s.dashboards)
  const selectedId = useDashboardStore((s) => s.selectedId)
  const loadDashboards = useDashboardStore((s) => s.load)
  const selectDashboard = useDashboardStore((s) => s.select)
  const createDashboard = useDashboardStore((s) => s.create)
  const updateDashboard = useDashboardStore((s) => s.update)
  const removeDashboard = useDashboardStore((s) => s.remove)
  const setLayoutLocal = useDashboardStore((s) => s.setLayoutLocal)
  const dashboardsReady = useDashboardStore((s) => s.ready)
  const dashboardsError = useDashboardStore((s) => s.error)

  const [editing, setEditing] = useState(false)
  const [draftLayout, setDraftLayout] = useState<DashboardLayoutItem[] | null>(null)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [editor, setEditor] = useState<EditorState | null>(null)
  const [showCreate, setShowCreate] = useState(false)
  const [showSettings, setShowSettings] = useState(false)
  const [focusedWidgetId, setFocusedWidgetId] = useState<string | null>(null)
  const [deleteConfirm, setDeleteConfirm] = useState(false)
  const [newName, setNewName] = useState('Nouveau tableau')
  const [newProjectId, setNewProjectId] = useState('')
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    void loadProjects()
    void loadDevices()
    void loadDashboards()
  }, [loadProjects, loadDevices, loadDashboards])

  const selected = useMemo(
    () => dashboards.find((d) => d.id === selectedId) ?? dashboards[0] ?? null,
    [dashboards, selectedId]
  )
  const activeLayout = editing && draftLayout ? draftLayout : (selected?.layout ?? [])

  useEffect(() => {
    const raw = sessionStorage.getItem('nexus.activate-widget')
    if (!raw) return
    try {
      const target = JSON.parse(raw) as {
        dashboardId: string
        widgetId: string
        mode?: 'edit'
      }
      if (target.dashboardId !== selected?.id) return
      sessionStorage.removeItem('nexus.activate-widget')
      const activateTimer = setTimeout(() => {
        setFocusedWidgetId(target.widgetId)
        if (target.mode === 'edit') {
          const item = selected.layout.find((entry) => entry.i === target.widgetId)
          if (item) {
            setEditing(false)
            setDraftLayout(null)
            setEditor({
              key: `floating-${item.i}-${Date.now()}`,
              mode: 'edit',
              itemId: item.i,
              type: item.type,
              config: { ...item.config }
            })
          }
        }
        requestAnimationFrame(() => {
          const element = Array.from(
            document.querySelectorAll<HTMLElement>('[data-widget-id]')
          ).find((item) => item.dataset.widgetId === target.widgetId)
          element?.scrollIntoView({ behavior: 'smooth', block: 'center' })
        })
      }, 0)
      const focusTimer = setTimeout(() => setFocusedWidgetId(null), 5000)
      return () => {
        clearTimeout(activateTimer)
        clearTimeout(focusTimer)
      }
    } catch {
      sessionStorage.removeItem('nexus.activate-widget')
    }
  }, [selected])

  const changeDashboard = useCallback(
    (id: string) => {
      setEditing(false)
      setDraftLayout(null)
      setShowSettings(false)
      setEditor(null)
      selectDashboard(id)
    },
    [selectDashboard]
  )

  const persistLayout = useCallback(
    async (dashboardId: string, layout: DashboardLayoutItem[]) => {
      try {
        await updateDashboard(dashboardId, { layout })
      } catch {
        // store already keeps the error
      }
    },
    [updateDashboard]
  )

  const scheduleSave = useCallback(
    (dashboardId: string, layout: DashboardLayoutItem[]) => {
      if (saveTimer.current) clearTimeout(saveTimer.current)
      saveTimer.current = setTimeout(() => {
        void persistLayout(dashboardId, layout)
      }, 800)
    },
    [persistLayout]
  )

  useEffect(
    () => () => {
      if (saveTimer.current) clearTimeout(saveTimer.current)
    },
    []
  )

  const mutateLayout = useCallback(
    (updater: (base: DashboardLayoutItem[]) => DashboardLayoutItem[]) => {
      if (!selected) return
      setDraftLayout((current) => {
        const base = current ?? selected.layout
        const next = updater(base)
        setLayoutLocal(selected.id, next)
        scheduleSave(selected.id, next)
        return next
      })
    },
    [selected, setLayoutLocal, scheduleSave]
  )

  const onLayoutChange = useCallback(
    (next: Layout) => {
      if (!editing || !selected) return
      setDraftLayout((current) => {
        const base = current ?? selected.layout
        const merged = mergeLayout(next, base)
        if (merged === base) return current
        setLayoutLocal(selected.id, merged)
        scheduleSave(selected.id, merged)
        return merged
      })
    },
    [editing, selected, scheduleSave, setLayoutLocal]
  )

  const startEdit = (): void => {
    if (!selected) return
    setDraftLayout(selected.layout.map((item) => ({ ...item, config: { ...item.config } })))
    setEditing(true)
    setNotice(null)
  }

  const cancelEdit = (): void => {
    if (saveTimer.current) clearTimeout(saveTimer.current)
    if (selected) void loadDashboards(true)
    setDraftLayout(null)
    setEditing(false)
    setEditor(null)
  }

  const saveEdit = async (): Promise<void> => {
    if (!selected || !draftLayout) return
    if (saveTimer.current) clearTimeout(saveTimer.current)
    setSaving(true)
    try {
      await updateDashboard(selected.id, { layout: draftLayout })
      setNotice('Tableau de bord enregistre.')
      setEditing(false)
      setDraftLayout(null)
      setEditor(null)
    } catch {
      setNotice('Impossible d enregistrer le tableau de bord.')
    } finally {
      setSaving(false)
    }
  }

  const removeWidget = (widgetId: string): void => {
    mutateLayout((base) => base.filter((item) => item.i !== widgetId))
  }

  const openAdd = (): void => {
    setEditor({
      key: `add-${nextId()}`,
      mode: 'add',
      type: 'metric'
    })
  }

  const openEdit = (item: DashboardLayoutItem): void => {
    setEditor({
      key: `edit-${item.i}-${nextId()}`,
      mode: 'edit',
      itemId: item.i,
      type: item.type,
      config: { ...item.config }
    })
  }

  const duplicateWidget = (item: DashboardLayoutItem): void => {
    mutateLayout((base) => [
      ...base,
      {
        ...item,
        i: nextId(),
        y: nextRow(base),
        config: {
          ...item.config,
          ...(item.config.metrics ? { metrics: [...item.config.metrics] } : {})
        }
      }
    ])
  }

  const handleEditorSubmit = (type: DashboardWidgetType, config: DashboardWidgetConfig): void => {
    if (!selected) return
    if (editor?.mode === 'edit' && editor.itemId) {
      const itemId = editor.itemId
      mutateLayout((base) =>
        base.map((item) => (item.i === itemId ? { ...item, type, config } : item))
      )
    } else {
      const size = WIDGET_REGISTRY[type].size
      mutateLayout((base) => [
        ...base,
        {
          i: nextId(),
          x: 0,
          y: nextRow(base),
          w: size.w,
          h: size.h,
          minW: 2,
          minH: 2,
          type,
          config
        }
      ])
    }
    setEditor(null)
  }

  const handleCreate = async (): Promise<void> => {
    if (!newName.trim()) return
    try {
      await createDashboard({
        name: newName.trim(),
        projectId: newProjectId || null,
        isDefault: dashboards.length === 0,
        layout: []
      })
      setShowCreate(false)
      setNewName('Nouveau tableau')
      setNewProjectId('')
    } catch {
      // store error
    }
  }

  const handleDelete = async (): Promise<void> => {
    if (!selected) return
    try {
      await removeDashboard(selected.id)
      setEditing(false)
      setDraftLayout(null)
      setEditor(null)
      setShowSettings(false)
      setDeleteConfirm(false)
    } catch {
      /* store */
    }
  }

  const handleRename = async (name: string): Promise<void> => {
    if (!selected || !name.trim() || name.trim() === selected.name) return
    try {
      await updateDashboard(selected.id, { name: name.trim() })
    } catch {
      /* store */
    }
  }

  const handleSetDefault = async (): Promise<void> => {
    if (!selected || selected.isDefault) return
    try {
      await updateDashboard(selected.id, { isDefault: true })
    } catch {
      /* store */
    }
  }

  const handleSetProject = async (projectId: string): Promise<void> => {
    if (!selected) return
    try {
      await updateDashboard(selected.id, { projectId: projectId || null })
    } catch {
      /* store */
    }
  }

  const renderWidget = (item: DashboardLayoutItem): React.JSX.Element => {
    const definition = WIDGET_REGISTRY[item.type]
    if (!definition) return <MissingWidget />
    const Component = definition.Component
    return <Component config={item.config} devices={devices} diagnostics={diagnostics} />
  }

  if (!dashboardsReady) {
    return (
      <div className="flex items-center gap-2 text-sm text-muted">
        <span className="size-2 animate-pulse rounded-full bg-accent" />
        Chargement du tableau de bord...
      </div>
    )
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Tableau de bord"
        description={`${today} - ${selected?.name ?? 'Aucun tableau'}${
          selected?.isDefault ? ' (par defaut)' : ''
        }`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            {editing ? (
              <>
                <Button variant="subtle" onClick={openAdd}>
                  <Plus size={15} />
                  Ajouter un widget
                </Button>
                <Button variant="subtle" onClick={cancelEdit}>
                  <RotateCcw size={15} />
                  Annuler
                </Button>
                <Button variant="primary" onClick={() => void saveEdit()} disabled={saving}>
                  <Save size={15} />
                  {saving ? 'Enregistrement...' : 'Enregistrer'}
                </Button>
              </>
            ) : (
              <>
                <Button variant="subtle" onClick={() => setShowCreate(true)}>
                  <Plus size={15} />
                  Nouveau tableau
                </Button>
                <Button variant="primary" onClick={startEdit} disabled={!selected}>
                  <Pencil size={15} />
                  Modifier
                </Button>
              </>
            )}
          </div>
        }
      />
      {editing ? <p className="-mt-3 text-xs text-muted">Déplace les widgets par leur en-tête. Redimensionne-les en tirant le coin en bas à droite, puis enregistre le tableau.</p> : null}

      {dashboardsError ? (
        <div className="rounded-lg border border-danger/30 bg-danger/10 px-4 py-3 text-xs text-danger">
          {dashboardsError}
        </div>
      ) : null}
      {notice ? (
        <div className="rounded-lg border border-success/30 bg-success/10 px-4 py-3 text-xs text-success">
          {notice}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex min-w-0 flex-1 flex-wrap gap-2">
          {dashboards.map((d) => (
            <button
              key={d.id}
              type="button"
              onClick={() => changeDashboard(d.id)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                d.id === selected?.id
                  ? 'border-accent bg-accent-soft text-accent'
                  : 'border-border bg-raised text-muted hover:text-text'
              }`}
            >
              {d.name}
              {d.isDefault ? ' *' : ''}
            </button>
          ))}
        </div>
        {selected ? (
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              onClick={() => setShowSettings((v) => !v)}
              aria-label="Parametres du tableau"
            >
              <Settings2 size={15} />
            </Button>
            <Button
              variant="ghost"
              onClick={() => navigate('/projects')}
              aria-label="Voir les projets"
            >
              <ArrowRight size={15} />
            </Button>
          </div>
        ) : null}
      </div>

      {showSettings && selected ? (
        <Card className="space-y-3 p-4">
          <p className="text-sm font-medium">Parametres du tableau</p>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="flex flex-col gap-1 text-[11px] text-muted">
              Nom
              <input
                className="rounded-md border border-border bg-base px-2.5 py-2 text-xs text-primary outline-none focus:border-accent"
                defaultValue={selected.name}
                onBlur={(e) => void handleRename(e.target.value)}
              />
            </label>
            <label className="flex flex-col gap-1 text-[11px] text-muted">
              Projet associe
              <select
                className="rounded-md border border-border bg-base px-2.5 py-2 text-xs text-primary outline-none focus:border-accent"
                value={selected.projectId ?? ''}
                onChange={(e) => void handleSetProject(e.target.value)}
              >
                <option value="">Aucun (global)</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex items-end gap-2">
              <Button
                variant="subtle"
                onClick={() => void handleSetDefault()}
                disabled={selected.isDefault}
              >
                <Check size={14} />
                {selected.isDefault ? 'Par defaut' : 'Definir par defaut'}
              </Button>
              <Button
                variant="ghost"
                className="text-danger hover:bg-danger/10 hover:text-danger"
                onClick={() => setDeleteConfirm(true)}
              >
                <Trash2 size={14} />
                Supprimer
              </Button>
            </div>
          </div>
        </Card>
      ) : null}

      {showCreate ? (
        <Card className="space-y-3 p-4">
          <p className="text-sm font-medium">Nouveau tableau de bord</p>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="flex flex-col gap-1 text-[11px] text-muted">
              Nom
              <input
                className="rounded-md border border-border bg-base px-2.5 py-2 text-xs text-primary"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
              />
            </label>
            <label className="flex flex-col gap-1 text-[11px] text-muted">
              Projet associe (optionnel)
              <select
                className="rounded-md border border-border bg-base px-2.5 py-2 text-xs text-primary"
                value={newProjectId}
                onChange={(e) => setNewProjectId(e.target.value)}
              >
                <option value="">Aucun (global)</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex items-end gap-2">
              <Button variant="primary" onClick={() => void handleCreate()}>
                Creer
              </Button>
              <Button variant="ghost" onClick={() => setShowCreate(false)}>
                Annuler
              </Button>
            </div>
          </div>
        </Card>
      ) : null}

      {!selected ? (
        <Card>
          <EmptyState
            icon={LayoutDashboard}
            title="Aucun tableau de bord"
            description="Creez un tableau pour organiser vos widgets."
            action={
              <Button variant="primary" onClick={() => setShowCreate(true)}>
                <Plus size={15} />
                Creer un tableau
              </Button>
            }
          />
        </Card>
      ) : activeLayout.length === 0 ? (
        <Card>
          <EmptyState
            icon={LayoutDashboard}
            title="Tableau vide"
            description={
              editing
                ? 'Ajoutez des widgets depuis le créateur visuel.'
                : 'Passez en mode edition pour ajouter des widgets.'
            }
            action={
              editing ? (
                <Button variant="primary" onClick={openAdd}>
                  <Plus size={15} />
                  Ajouter un widget
                </Button>
              ) : (
                <Button variant="primary" onClick={startEdit}>
                  <Pencil size={15} />
                  Modifier le tableau
                </Button>
              )
            }
          />
        </Card>
      ) : (
        <div ref={containerRef} className="nexus-dashboard-grid">
          {mounted ? (
            <GridLayout
              width={width}
              layout={activeLayout.map(({ i, x, y, w, h, minW, minH }) => ({
                i,
                x,
                y,
                w,
                h,
                minW,
                minH
              }))}
              gridConfig={{ cols: 12, rowHeight: 42, margin: [12, 12] }}
              dragConfig={{ enabled: editing }}
              resizeConfig={{ enabled: editing }}
              compactor={FREE_COMPACTOR}
              onLayoutChange={onLayoutChange}
            >
              {activeLayout.map((item) => (
                <div
                  key={item.i}
                  data-widget-id={item.i}
                  title={editing ? 'Fais glisser le coin inférieur droit pour redimensionner' : undefined}
                  className={`relative h-full ${focusedWidgetId === item.i ? 'rounded-xl ring-2 ring-accent animate-pulse' : ''}`}
                >
                  {editing ? (
                    <div className="absolute right-2 top-2 z-10 flex gap-1">
                      <button
                        type="button"
                        aria-label="Afficher le widget sur le bureau"
                        title="Afficher sur le bureau"
                        onClick={() => {
                          if (!selected) return
                          void window.nexus.widgets.open(selected.id, item.i).then((result) => {
                            setNotice(
                              result.ok ? 'Widget affiché sur le bureau.' : result.error.message
                            )
                          })
                        }}
                        className="rounded-md border border-border bg-surface/90 p-1 text-muted hover:text-accent"
                      >
                        <PictureInPicture2 size={13} />
                      </button>
                      <button
                        type="button"
                        aria-label="Modifier le widget"
                        onClick={() => openEdit(item)}
                        className="rounded-md border border-border bg-surface/90 p-1 text-muted hover:text-accent"
                      >
                        <Pencil size={13} />
                      </button>
                      <button
                        type="button"
                        aria-label="Dupliquer le widget"
                        onClick={() => duplicateWidget(item)}
                        className="rounded-md border border-border bg-surface/90 p-1 text-muted hover:text-accent"
                      >
                        <Copy size={13} />
                      </button>
                      <button
                        type="button"
                        aria-label="Supprimer le widget"
                        onClick={() => removeWidget(item.i)}
                        className="rounded-md border border-border bg-surface/90 p-1 text-muted hover:text-danger"
                      >
                        <X size={13} />
                      </button>
                    </div>
                  ) : null}
                  <div className={`h-full ${editing ? 'rounded-xl ring-1 ring-accent/30' : ''}`}>
                    {renderWidget(item)}
                  </div>
                </div>
              ))}
            </GridLayout>
          ) : null}
        </div>
      )}

      {editor ? (
        <WidgetEditor
          key={editor.key}
          mode={editor.mode}
          initialType={editor.type}
          initialConfig={editor.config}
          devices={devices}
          diagnostics={diagnostics}
          onClose={() => setEditor(null)}
          onSubmit={handleEditorSubmit}
        />
      ) : null}

      <ConfirmDialog
        open={deleteConfirm}
        title="Supprimer ce tableau ?"
        description={selected ? `Le tableau "${selected.name}" sera supprime.` : ''}
        onClose={() => setDeleteConfirm(false)}
        onConfirm={async () => {
          await handleDelete()
        }}
      />
    </div>
  )
}
