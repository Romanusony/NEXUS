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
import { useSettingsStore } from '../store/settings-store'
import type {
  DashboardLayoutItem,
  DashboardWidgetConfig,
  DashboardWidgetType
} from '@shared/types/dashboard'
import { formatDate } from '../lib/format'
import { useI18n } from '../hooks/use-i18n'
import { dashboardWidgetSizeLimits } from '@shared/constants/widget-sizing'
import {
  DASHBOARD_COLS,
  nextWidgetPosition,
  resolveLayoutCollisions
} from '@shared/lib/dashboard-layout'

/**
 * Placement libre : les widgets restent exactement la ou ils sont deposes.
 * `preventCollision` empêche react-grid-layout de pousser les autres widgets
 * (ce qui provoquait des décalages en cascade vers la gauche).
 */
const FREE_COMPACTOR = { ...noCompactor, preventCollision: true }

function nextId(): string {
  return `w-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
}

const RESIZE_HANDLES = ['se', 'e', 's', 'sw', 'w', 'nw', 'n', 'ne'] as const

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
  const { t } = useI18n()
  const navigate = useNavigate()

  const { data: diagnostics } = useDiagnostics(5000)
  const [today] = useState(() => formatDate(Date.now()))

  const projects = useProjectStore((s) => s.projects)
  const loadProjects = useProjectStore((s) => s.load)
  const devices = useDeviceStore((s) => s.devices)
  const loadDevices = useDeviceStore((s) => s.load)
  const settings = useSettingsStore((s) => s.settings)

  const dashboards = useDashboardStore((s) => s.dashboards)
  const selectedId = useDashboardStore((s) => s.selectedId)
  const loadDashboards = useDashboardStore((s) => s.load)
  const selectDashboard = useDashboardStore((s) => s.select)
  const createDashboard = useDashboardStore((s) => s.create)
  const updateDashboard = useDashboardStore((s) => s.update)
  const removeDashboard = useDashboardStore((s) => s.remove)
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
  const [newName, setNewName] = useState(() => t('dashboard.newDashboard'))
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

  useEffect(
    () => () => {
      if (saveTimer.current) clearTimeout(saveTimer.current)
    },
    []
  )

  const mutateLayout = useCallback(
    (updater: (base: DashboardLayoutItem[]) => DashboardLayoutItem[]) => {
      if (!selected) return
      setDraftLayout((current) => resolveLayoutCollisions(updater(current ?? selected.layout)))
    },
    [selected]
  )

  const onLayoutChange = useCallback(
    (next: Layout) => {
      if (!editing || !selected) return
      setDraftLayout((current) => {
        const base = current ?? selected.layout
        const merged = mergeLayout(next, base)
        return merged === base ? current : merged
      })
    },
    [editing, selected]
  )

  /** Garantit un placement sans chevauchement après chaque déplacement/redimensionnement. */
  const onInteractionStop = useCallback(
    (next: Layout, _oldItem: unknown, newItem: unknown) => {
      if (!editing || !selected) return
      const priorityId =
        newItem && typeof newItem === 'object' && 'i' in newItem
          ? String((newItem as { i: string }).i)
          : undefined
      setDraftLayout((current) => {
        const base = current ?? selected.layout
        const merged = mergeLayout(next, base)
        const safe = resolveLayoutCollisions(merged, DASHBOARD_COLS, priorityId)
        return safe === base ? current : safe
      })
    },
    [editing, selected]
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
      setNotice(t('dashboard.saved'))
      setEditing(false)
      setDraftLayout(null)
      setEditor(null)
    } catch {
      setNotice(t('dashboard.saveError'))
    } finally {
      setSaving(false)
    }
  }

  const removeWidget = (widgetId: string): void => {
    if (selected && !editing) {
      void updateDashboard(selected.id, {
        layout: selected.layout.filter((item) => item.i !== widgetId)
      })
        .then(() => setNotice(null))
        .catch(() => setNotice(t('dashboard.deleteWidgetError')))
      return
    }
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
    mutateLayout((base) => {
      const position = nextWidgetPosition(base, item.w, item.h, DASHBOARD_COLS, item.x)
      return [
        ...base,
        {
          ...item,
          i: nextId(),
          x: position.x,
          y: position.y,
          config: {
            ...item.config,
            ...(item.config.metrics ? { metrics: [...item.config.metrics] } : {})
          }
        }
      ]
    })
  }

  const handleEditorSubmit = (type: DashboardWidgetType, config: DashboardWidgetConfig): void => {
    if (!selected) return
    if (!editing && editor?.itemId) {
      void updateDashboard(selected.id, {
        layout: selected.layout.map((item) =>
          item.i === editor.itemId
            ? { ...item, ...dashboardWidgetSizeLimits(type), type, config }
            : item
        )
      }).catch(() => setNotice(t('dashboard.saveError')))
      setEditor(null)
      return
    }
    if (editor?.mode === 'edit' && editor.itemId) {
      const itemId = editor.itemId
      mutateLayout((base) =>
        base.map((item) =>
          item.i === itemId ? { ...item, ...dashboardWidgetSizeLimits(type), type, config } : item
        )
      )
    } else {
      const size = WIDGET_REGISTRY[type].size
      const sizeLimits = dashboardWidgetSizeLimits(type)
      mutateLayout((base) => {
        const position = nextWidgetPosition(base, size.w, size.h, DASHBOARD_COLS)
        return [
          ...base,
          {
            i: nextId(),
            x: position.x,
            y: position.y,
            w: size.w,
            h: size.h,
            ...sizeLimits,
            type,
            config
          }
        ]
      })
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
      setNewName(t('dashboard.newDashboard'))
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
    return (
      <Component
        config={item.config}
        devices={devices}
        diagnostics={diagnostics}
        wledStrips={settings?.wledStrips}
        wledGroups={settings?.wledGroups}
      />
    )
  }

  if (!dashboardsReady) {
    return (
      <div className="flex items-center gap-2 text-sm text-muted">
        <span className="size-2 animate-pulse rounded-full bg-accent" />
        {t('dashboard.loading')}
      </div>
    )
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={t('dashboard.title')}
        description={`${today} - ${selected?.name ?? t('dashboard.empty')}${selected?.isDefault ? ' ' + t('dashboard.default') : ''}`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            {editing ? (
              <>
                <Button variant="subtle" onClick={openAdd}>
                  <Plus size={15} />
                  {t('dashboard.addWidgetBtn')}
                </Button>
                <Button
                  variant="subtle"
                  onClick={() =>
                    mutateLayout((items) =>
                      items.reduce<DashboardLayoutItem[]>(
                        (done, item) => [
                          ...done,
                          { ...item, ...nextWidgetPosition(done, item.w, item.h, DASHBOARD_COLS) }
                        ],
                        []
                      )
                    )
                  }
                >
                  Réinitialiser la disposition
                </Button>
                <Button variant="subtle" onClick={cancelEdit}>
                  <RotateCcw size={15} />
                  {t('dashboard.cancel')}
                </Button>
                <Button variant="primary" onClick={() => void saveEdit()} disabled={saving}>
                  <Save size={15} />
                  {saving ? t('dashboard.saving') : t('dashboard.save')}
                </Button>
              </>
            ) : (
              <>
                <Button variant="subtle" onClick={() => setShowCreate(true)}>
                  <Plus size={15} />
                  {t('dashboard.new')}
                </Button>
                <Button variant="primary" onClick={startEdit} disabled={!selected}>
                  <Pencil size={15} />
                  {t('dashboard.modify')}
                </Button>
              </>
            )}
          </div>
        }
      />
      {!editing && activeLayout.length === 0 && (
        <div className="lab">
          <div className="tiles">
            {[
              {
                title: 'Connecter un appareil',
                hint: 'USB, Bluetooth, MQTT ou Wi-Fi',
                path: '/devices'
              },
              { title: 'Préparer une sortie', hint: 'Météo, BMX et drone', path: '/weather' },
              { title: 'Ouvrir l’atelier', hint: 'Moniteur série, courbes et GPIO', path: '/usb' }
            ].map(({ title, hint, path }) => (
              <button
                key={path}
                style={{ textAlign: 'left', padding: 18 }}
                onClick={() => navigate(path)}
              >
                <strong className="text-sm">{title} ↗</strong>
                <p>{hint}</p>
              </button>
            ))}
          </div>
        </div>
      )}
      {editing ? <p className="-mt-3 text-xs text-muted">{t('dashboard.editHint')}</p> : null}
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
              aria-label={t('dashboard.settingsTitle')}
            >
              <Settings2 size={15} />
            </Button>
            <Button
              variant="ghost"
              onClick={() => navigate('/projects')}
              aria-label={t('dashboard.viewProjects')}
            >
              <ArrowRight size={15} />
            </Button>
          </div>
        ) : null}
      </div>

      {showSettings && selected ? (
        <Card className="space-y-3 p-4">
          <p className="text-sm font-medium">{t('dashboard.settingsTitle')}</p>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="flex flex-col gap-1 text-[11px] text-muted">
              {t('dashboard.name')}
              <input
                className="rounded-md border border-border bg-base px-2.5 py-2 text-xs text-primary outline-none focus:border-accent"
                defaultValue={selected.name}
                onBlur={(e) => void handleRename(e.target.value)}
              />
            </label>
            <label className="flex flex-col gap-1 text-[11px] text-muted">
              {t('dashboard.project')}
              <select
                className="rounded-md border border-border bg-base px-2.5 py-2 text-xs text-primary outline-none focus:border-accent"
                value={selected.projectId ?? ''}
                onChange={(e) => void handleSetProject(e.target.value)}
              >
                <option value="">{t('dashboard.noneGlobal')}</option>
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
                {selected.isDefault ? t('dashboard.isDefault') : t('dashboard.setDefault')}
              </Button>
              <Button
                variant="ghost"
                className="text-danger hover:bg-danger/10 hover:text-danger"
                onClick={() => setDeleteConfirm(true)}
              >
                <Trash2 size={14} />
                {t('dashboard.delete')}
              </Button>
            </div>
          </div>
        </Card>
      ) : null}

      {showCreate ? (
        <Card className="space-y-3 p-4">
          <p className="text-sm font-medium">{t('dashboard.newTitle')}</p>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="flex flex-col gap-1 text-[11px] text-muted">
              {t('dashboard.name')}
              <input
                className="rounded-md border border-border bg-base px-2.5 py-2 text-xs text-primary"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
              />
            </label>
            <label className="flex flex-col gap-1 text-[11px] text-muted">
              {t('dashboard.project')} (optionnel)
              <select
                className="rounded-md border border-border bg-base px-2.5 py-2 text-xs text-primary"
                value={newProjectId}
                onChange={(e) => setNewProjectId(e.target.value)}
              >
                <option value="">{t('dashboard.noneGlobal')}</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex items-end gap-2">
              <Button variant="primary" onClick={() => void handleCreate()}>
                {t('dashboard.create')}
              </Button>
              <Button variant="ghost" onClick={() => setShowCreate(false)}>
                {t('dashboard.cancel')}
              </Button>
            </div>
          </div>
        </Card>
      ) : null}

      {!selected ? (
        <Card>
          <EmptyState
            icon={LayoutDashboard}
            title={t('dashboard.empty')}
            description={t('dashboard.emptyDesc')}
            action={
              <Button variant="primary" onClick={() => setShowCreate(true)}>
                <Plus size={15} />
                {t('dashboard.create')} un tableau
              </Button>
            }
          />
        </Card>
      ) : activeLayout.length === 0 ? (
        <Card>
          <EmptyState
            icon={LayoutDashboard}
            title={t('dashboard.emptyBoard')}
            description={editing ? t('dashboard.emptyBoardEdit') : t('dashboard.emptyBoardView')}
            action={
              editing ? (
                <Button variant="primary" onClick={openAdd}>
                  <Plus size={15} />
                  {t('dashboard.addWidgetBtn')}
                </Button>
              ) : (
                <Button variant="primary" onClick={startEdit}>
                  <Pencil size={15} />
                  {t('dashboard.modify')} le tableau
                </Button>
              )
            }
          />
        </Card>
      ) : (
        <MeasuredGrid>
          {(width) => (
            <GridLayout
              width={width}
              layout={activeLayout.map((item) => {
                const limits = dashboardWidgetSizeLimits(item.type)
                return {
                  i: item.i,
                  x: item.x,
                  y: item.y,
                  w: item.w,
                  h: item.h,
                  minW: Math.max(item.minW ?? limits.minW, limits.minW),
                  minH: Math.max(item.minH ?? limits.minH, limits.minH),
                  maxW: item.maxW ?? limits.maxW,
                  maxH: Math.max(item.maxH ?? limits.maxH, item.h)
                }
              })}
              gridConfig={{ cols: DASHBOARD_COLS, rowHeight: 42, margin: [12, 12] }}
              dragConfig={{ enabled: editing, cancel: 'button, input, select, textarea, a' }}
              resizeConfig={{ enabled: editing, handles: [...RESIZE_HANDLES] }}
              compactor={FREE_COMPACTOR}
              className={editing ? 'nexus-grid-editing' : undefined}
              onLayoutChange={onLayoutChange}
              onDragStop={onInteractionStop}
              onResizeStop={onInteractionStop}
            >
              {activeLayout.map((item) => (
                <div
                  key={item.i}
                  data-widget-id={item.i}
                  title={editing ? t('dashboard.editHint') : undefined}
                  className={`dashboard-widget-container relative h-full ${focusedWidgetId === item.i ? 'rounded-xl ring-2 ring-accent animate-pulse' : ''}`}
                >
                  {editing ? (
                    <div className="absolute right-2 top-2 z-10 flex gap-1">
                      <button
                        type="button"
                        aria-label={t('dashboard.showOnDesktop')}
                        title={t('dashboard.showOnDesktop')}
                        onClick={() => {
                          if (!selected) return
                          void window.nexus.widgets.open(selected.id, item.i).then((result) => {
                            setNotice(result.ok ? t('dashboard.widgetAdded') : result.error.message)
                          })
                        }}
                        className="rounded-md border border-border bg-surface/90 p-1 text-muted hover:text-accent"
                      >
                        <PictureInPicture2 size={13} />
                      </button>
                      <button
                        type="button"
                        aria-label={t('dashboard.modify')}
                        onClick={() => openEdit(item)}
                        className="rounded-md border border-border bg-surface/90 p-1 text-muted hover:text-accent"
                      >
                        <Pencil size={13} />
                      </button>
                      <button
                        type="button"
                        aria-label={t('dashboard.duplicate')}
                        onClick={() => duplicateWidget(item)}
                        className="rounded-md border border-border bg-surface/90 p-1 text-muted hover:text-accent"
                      >
                        <Copy size={13} />
                      </button>
                      <button
                        type="button"
                        aria-label={t('dashboard.removeWidget')}
                        onClick={() => removeWidget(item.i)}
                        className="rounded-md border border-border bg-surface/90 p-1 text-muted hover:text-danger"
                      >
                        <X size={13} />
                      </button>
                    </div>
                  ) : null}
                  <div
                    className={`h-full overflow-auto ${editing ? 'rounded-xl ring-1 ring-accent/30' : ''}`}
                  >
                    {renderWidget(item)}
                  </div>
                </div>
              ))}
            </GridLayout>
          )}
        </MeasuredGrid>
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
        title={t('dashboard.deleteConfirm')}
        description={
          selected ? t('dashboard.deleteConfirmDesc').replace('{name}', selected.name) : ''
        }
        onClose={() => setDeleteConfirm(false)}
        onConfirm={async () => {
          await handleDelete()
        }}
      />
    </div>
  )
}

function MeasuredGrid({ children }: { children: (width: number) => React.JSX.Element }) {
  const { width, containerRef, mounted } = useContainerWidth({ measureBeforeMount: true })
  return (
    <div ref={containerRef} className="nexus-dashboard-grid">
      {mounted && width > 0 ? children(width) : null}
    </div>
  )
}
