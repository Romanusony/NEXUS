import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { GridLayout, useContainerWidth, verticalCompactor, type Layout } from 'react-grid-layout'
import { ArrowRight, Check, LayoutDashboard, Pencil, Plus, RotateCcw, Save, Settings2, Trash2, X } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { PageHeader } from '../components/page-header'
import { Button, Card, EmptyState } from '../components/ui'
import { ConfirmDialog } from '../components/confirm-dialog'
import { StatDevicesWidget, StatMqttWidget, DeviceStatusWidget, MetricWidget, TelemetryChartWidget, MissingWidget } from '../components/dashboard-widgets'
import { useDiagnostics } from '../hooks/use-diagnostics'
import { useDeviceStore } from '../store/device-store'
import { useProjectStore } from '../store/project-store'
import { useDashboardStore } from '../store/dashboard-store'
import type { DashboardLayoutItem, DashboardWidgetType } from '@shared/types/dashboard'
import { formatDate } from '../lib/format'

const WIDGET_CATALOG: Array<{ type: DashboardWidgetType; label: string; description: string; w: number; h: number; needsDevice?: boolean; needsMetric?: boolean }> = [
  { type: 'stat-devices', label: 'Statut appareils', description: 'Nombre total et en ligne.', w: 3, h: 3 },
  { type: 'stat-mqtt', label: 'Statut MQTT', description: 'Etat du broker local.', w: 3, h: 3 },
  { type: 'device-status', label: 'Liste appareils', description: 'Presence et derniere communication.', w: 6, h: 6 },
  { type: 'metric', label: 'Mesure en direct', description: 'Valeur d une metrique d un appareil.', w: 3, h: 3, needsDevice: true, needsMetric: true },
  { type: 'telemetry-chart', label: 'Graphique historique', description: 'Historique 24h d une metrique.', w: 6, h: 5, needsDevice: true, needsMetric: true }
]

function nextId(): string {
  return `w-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
}

function mergeLayout(rgl: Layout, current: DashboardLayoutItem[]): DashboardLayoutItem[] {
  const byId = new Map(current.map((item) => [item.i, item]))
  return rgl.map((item) => {
    const existing = byId.get(item.i)
    if (existing) return { ...existing, x: item.x, y: item.y, w: item.w, h: item.h }
    return { i: item.i, x: item.x, y: item.y, w: item.w, h: item.h, type: 'stat-devices', config: {} } as DashboardLayoutItem
  })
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
  const [showLibrary, setShowLibrary] = useState(false)
  const [showCreate, setShowCreate] = useState(false)
  const [showSettings, setShowSettings] = useState(false)
  const [deleteConfirm, setDeleteConfirm] = useState(false)
  const [newName, setNewName] = useState('Nouveau tableau')
  const [newProjectId, setNewProjectId] = useState('')
  const [addType, setAddType] = useState<DashboardWidgetType>('metric')
  const [addDeviceId, setAddDeviceId] = useState('')
  const [addMetricKey, setAddMetricKey] = useState('temperature')
  const [addTitle, setAddTitle] = useState('')
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => { void loadProjects(); void loadDevices(); void loadDashboards() }, [loadProjects, loadDevices, loadDashboards])

  const selected = useMemo(() => dashboards.find((d) => d.id === selectedId) ?? dashboards[0] ?? null, [dashboards, selectedId])
  const activeLayout = editing && draftLayout ? draftLayout : (selected?.layout ?? [])

  const changeDashboard = useCallback((id: string) => {
    setEditing(false)
    setDraftLayout(null)
    setShowLibrary(false)
    setShowSettings(false)
    selectDashboard(id)
  }, [selectDashboard])

  const persistLayout = useCallback(async (dashboardId: string, layout: DashboardLayoutItem[]) => {
    try {
      await updateDashboard(dashboardId, { layout })
    } catch {
      // store already keeps the error
    }
  }, [updateDashboard])

  const scheduleSave = useCallback((dashboardId: string, layout: DashboardLayoutItem[]) => {
    if (saveTimer.current) clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(() => { void persistLayout(dashboardId, layout) }, 800)
  }, [persistLayout])

  useEffect(() => () => { if (saveTimer.current) clearTimeout(saveTimer.current) }, [])

  const onLayoutChange = useCallback((next: Layout) => {
    if (!editing || !selected) return
    setDraftLayout((current) => {
      const merged = mergeLayout(next, current ?? selected.layout)
      setLayoutLocal(selected.id, merged)
      scheduleSave(selected.id, merged)
      return merged
    })
  }, [editing, selected, scheduleSave, setLayoutLocal])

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
    } catch {
      setNotice('Impossible d enregistrer le tableau de bord.')
    } finally {
      setSaving(false)
    }
  }

  const removeWidget = (widgetId: string): void => {
    if (!selected) return
    setDraftLayout((current) => {
      const base = current ?? selected.layout
      const next = base.filter((item) => item.i !== widgetId)
      setLayoutLocal(selected.id, next)
      scheduleSave(selected.id, next)
      return next
    })
  }

  const addWidget = (): void => {
    if (!selected) return
    const def = WIDGET_CATALOG.find((w) => w.type === addType)
    if (!def) return
    if ((def.needsDevice && !addDeviceId) || (def.needsMetric && !addMetricKey)) return
    const item: DashboardLayoutItem = {
      i: nextId(),
      x: 0,
      y: Infinity,
      w: def.w,
      h: def.h,
      minW: 2,
      minH: 2,
      type: def.type,
      config: {
        ...(def.needsDevice ? { deviceId: addDeviceId } : {}),
        ...(def.needsMetric ? { metricKey: addMetricKey } : {}),
        ...(addTitle.trim() ? { title: addTitle.trim() } : {})
      }
    }
    setDraftLayout((current) => {
      const base = current ?? selected.layout
      const next = [...base, item]
      setLayoutLocal(selected.id, next)
      scheduleSave(selected.id, next)
      return next
    })
    setShowLibrary(false)
    setAddTitle('')
  }

  const handleCreate = async (): Promise<void> => {
    if (!newName.trim()) return
    try {
      await createDashboard({ name: newName.trim(), projectId: newProjectId || null, isDefault: dashboards.length === 0, layout: [] })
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
      setShowLibrary(false)
      setShowSettings(false)
      setDeleteConfirm(false)
    } catch { /* store */ }
  }

  const handleRename = async (name: string): Promise<void> => {
    if (!selected || !name.trim() || name.trim() === selected.name) return
    try { await updateDashboard(selected.id, { name: name.trim() }) } catch { /* store */ }
  }

  const handleSetDefault = async (): Promise<void> => {
    if (!selected || selected.isDefault) return
    try { await updateDashboard(selected.id, { isDefault: true }) } catch { /* store */ }
  }

  const handleSetProject = async (projectId: string): Promise<void> => {
    if (!selected) return
    try { await updateDashboard(selected.id, { projectId: projectId || null }) } catch { /* store */ }
  }

  const renderWidget = (item: DashboardLayoutItem): React.JSX.Element => {
    switch (item.type) {
      case 'stat-devices': return <StatDevicesWidget devices={devices} />
      case 'stat-mqtt': return <StatMqttWidget diagnostics={diagnostics} />
      case 'device-status': return <DeviceStatusWidget devices={devices} />
      case 'metric': return <MetricWidget config={item.config} devices={devices} />
      case 'telemetry-chart': return <TelemetryChartWidget config={item.config} devices={devices} />
      default: return <MissingWidget />
    }
  }

  if (!dashboardsReady) {
    return <div className="flex items-center gap-2 text-sm text-muted"><span className="size-2 animate-pulse rounded-full bg-accent" />Chargement du tableau de bord...</div>
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Tableau de bord"
        description={`${today} - ${selected?.name ?? 'Aucun tableau'}${selected?.isDefault ? ' (par defaut)' : ''}`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            {editing ? (
              <>
                <Button variant="subtle" onClick={() => setShowLibrary((v) => !v)}><Plus size={15} />Ajouter un widget</Button>
                <Button variant="subtle" onClick={cancelEdit}><RotateCcw size={15} />Annuler</Button>
                <Button variant="primary" onClick={() => void saveEdit()} disabled={saving}><Save size={15} />{saving ? 'Enregistrement...' : 'Enregistrer'}</Button>
              </>
            ) : (
              <>
                <Button variant="subtle" onClick={() => setShowCreate(true)}><Plus size={15} />Nouveau tableau</Button>
                <Button variant="primary" onClick={startEdit} disabled={!selected}><Pencil size={15} />Modifier</Button>
              </>
            )}
          </div>
        }
      />

      {dashboardsError ? <div className="rounded-lg border border-danger/30 bg-danger/10 px-4 py-3 text-xs text-danger">{dashboardsError}</div> : null}
      {notice ? <div className="rounded-lg border border-success/30 bg-success/10 px-4 py-3 text-xs text-success">{notice}</div> : null}

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex min-w-0 flex-1 flex-wrap gap-2">
          {dashboards.map((d) => (
            <button key={d.id} type="button" onClick={() => changeDashboard(d.id)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${d.id === selected?.id ? 'border-accent bg-accent-soft text-accent' : 'border-border bg-raised text-muted hover:text-text'}`}>
              {d.name}{d.isDefault ? ' *' : ''}
            </button>
          ))}
        </div>
        {selected ? (
          <div className="flex items-center gap-1">
            <Button variant="ghost" onClick={() => setShowSettings((v) => !v)} aria-label="Parametres du tableau"><Settings2 size={15} /></Button>
            <Button variant="ghost" onClick={() => navigate('/projects')} aria-label="Voir les projets"><ArrowRight size={15} /></Button>
          </div>
        ) : null}
      </div>

      {showSettings && selected ? (
        <Card className="space-y-3 p-4">
          <p className="text-sm font-medium">Parametres du tableau</p>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="flex flex-col gap-1 text-[11px] text-muted">Nom
              <input className="rounded-md border border-border bg-base px-2.5 py-2 text-xs text-primary outline-none focus:border-accent" defaultValue={selected.name}
                onBlur={(e) => void handleRename(e.target.value)} />
            </label>
            <label className="flex flex-col gap-1 text-[11px] text-muted">Projet associe
              <select className="rounded-md border border-border bg-base px-2.5 py-2 text-xs text-primary outline-none focus:border-accent" value={selected.projectId ?? ''}
                onChange={(e) => void handleSetProject(e.target.value)}>
                <option value="">Aucun (global)</option>
                {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </label>
            <div className="flex items-end gap-2">
              <Button variant="subtle" onClick={() => void handleSetDefault()} disabled={selected.isDefault}><Check size={14} />{selected.isDefault ? 'Par defaut' : 'Definir par defaut'}</Button>
              <Button variant="ghost" className="text-danger hover:bg-danger/10 hover:text-danger" onClick={() => setDeleteConfirm(true)}><Trash2 size={14} />Supprimer</Button>
            </div>
          </div>
        </Card>
      ) : null}

      {showLibrary && editing ? (
        <Card className="space-y-3 p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-medium">Bibliotheque de widgets</p>
            <button type="button" className="text-muted hover:text-text" onClick={() => setShowLibrary(false)} aria-label="Fermer"><X size={16} /></button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {WIDGET_CATALOG.map((w) => (
              <button key={w.type} type="button" onClick={() => { setAddType(w.type); if (w.needsDevice && !addDeviceId && devices[0]) setAddDeviceId(devices[0].id) }}
                className={`rounded-lg border p-3 text-left transition-colors ${addType === w.type ? 'border-accent bg-accent-soft/30' : 'border-border bg-raised/30 hover:border-accent/40'}`}>
                <p className="text-xs font-medium">{w.label}</p>
                <p className="mt-1 text-[11px] text-muted">{w.description}</p>
              </button>
            ))}
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            {WIDGET_CATALOG.find((w) => w.type === addType)?.needsDevice ? (
              <label className="flex flex-col gap-1 text-[11px] text-muted">Appareil
                <select className="rounded-md border border-border bg-base px-2.5 py-2 text-xs text-primary" value={addDeviceId} onChange={(e) => setAddDeviceId(e.target.value)}>
                  <option value="">Selectionner...</option>
                  {devices.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
              </label>
            ) : <div />}
            {WIDGET_CATALOG.find((w) => w.type === addType)?.needsMetric ? (
              <label className="flex flex-col gap-1 text-[11px] text-muted">Metrique
                <select className="rounded-md border border-border bg-base px-2.5 py-2 text-xs text-primary" value={addMetricKey} onChange={(e) => setAddMetricKey(e.target.value)}>
                  {['temperature', 'humidity', 'pressure', 'luminosity', 'soil_moisture', 'battery'].map((k) => <option key={k} value={k}>{k}</option>)}
                </select>
              </label>
            ) : <div />}
            <label className="flex flex-col gap-1 text-[11px] text-muted">Titre (optionnel)
              <input className="rounded-md border border-border bg-base px-2.5 py-2 text-xs text-primary" value={addTitle} onChange={(e) => setAddTitle(e.target.value)} placeholder="Titre personnalise" />
            </label>
          </div>
          <div className="flex justify-end"><Button variant="primary" onClick={addWidget}><Plus size={14} />Ajouter au tableau</Button></div>
        </Card>
      ) : null}

      {showCreate ? (
        <Card className="space-y-3 p-4">
          <p className="text-sm font-medium">Nouveau tableau de bord</p>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="flex flex-col gap-1 text-[11px] text-muted">Nom
              <input className="rounded-md border border-border bg-base px-2.5 py-2 text-xs text-primary" value={newName} onChange={(e) => setNewName(e.target.value)} />
            </label>
            <label className="flex flex-col gap-1 text-[11px] text-muted">Projet associe (optionnel)
              <select className="rounded-md border border-border bg-base px-2.5 py-2 text-xs text-primary" value={newProjectId} onChange={(e) => setNewProjectId(e.target.value)}>
                <option value="">Aucun (global)</option>
                {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </label>
            <div className="flex items-end gap-2">
              <Button variant="primary" onClick={() => void handleCreate()}>Creer</Button>
              <Button variant="ghost" onClick={() => setShowCreate(false)}>Annuler</Button>
            </div>
          </div>
        </Card>
      ) : null}

      {!selected ? (
        <Card><EmptyState icon={LayoutDashboard} title="Aucun tableau de bord" description="Creez un tableau pour organiser vos widgets." action={<Button variant="primary" onClick={() => setShowCreate(true)}><Plus size={15} />Creer un tableau</Button>} /></Card>
      ) : activeLayout.length === 0 ? (
        <Card><EmptyState icon={LayoutDashboard} title="Tableau vide" description={editing ? 'Ajoutez des widgets depuis la bibliotheque.' : 'Passez en mode edition pour ajouter des widgets.'} action={editing ? <Button variant="primary" onClick={() => setShowLibrary(true)}><Plus size={15} />Ajouter un widget</Button> : <Button variant="primary" onClick={startEdit}><Pencil size={15} />Modifier le tableau</Button>} /></Card>
      ) : (
        <div ref={containerRef} className="nexus-dashboard-grid">
          {mounted ? (
            <GridLayout
              width={width}
              layout={activeLayout.map(({ i, x, y, w, h, minW, minH }) => ({ i, x, y, w, h, minW, minH }))}
              gridConfig={{ cols: 12, rowHeight: 42, margin: [12, 12] }}
              dragConfig={{ enabled: editing }}
              resizeConfig={{ enabled: editing }}
              compactor={verticalCompactor}
              onLayoutChange={onLayoutChange}
            >
              {activeLayout.map((item) => (
                <div key={item.i} className="relative h-full">
                  {editing ? (
                    <button type="button" aria-label="Supprimer le widget" onClick={() => removeWidget(item.i)}
                      className="absolute right-2 top-2 z-10 rounded-md border border-border bg-surface/90 p-1 text-muted hover:text-danger">
                      <X size={13} />
                    </button>
                  ) : null}
                  <div className={`h-full ${editing ? 'ring-1 ring-accent/30 rounded-xl' : ''}`}>
                    {renderWidget(item)}
                  </div>
                </div>
              ))}
            </GridLayout>
          ) : null}
        </div>
      )}

      <ConfirmDialog open={deleteConfirm} title="Supprimer ce tableau ?" description={selected ? `Le tableau "${selected.name}" sera supprime.` : ''}
        onClose={() => setDeleteConfirm(false)} onConfirm={async () => { await handleDelete() }} />
    </div>
  )
}
