import { Lightbulb, Plus, RefreshCw, Search, Star, Trash2, Users } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { PageHeader } from '../components/page-header'
import { Button, Card, CardHeader } from '../components/ui'
import { useSettingsStore } from '../store/settings-store'
import { useProjectStore } from '../store/project-store'
import type { Settings } from '@shared/schemas/settings'
import { useI18n } from '../hooks/use-i18n'

type WledStrip = Settings['wledStrips'][number]
type WledGroup = Settings['wledGroups'][number]
interface WledPreset { id: number; name: string }
interface FoundWled { host: string; name: string; version: string | null }

export function WledPage(): React.JSX.Element {
  const { t } = useI18n()
  const [searchParams] = useSearchParams()
  const highlightedStripId = searchParams.get('strip')
  const settings = useSettingsStore((s) => s.settings)
  const updateSettings = useSettingsStore((s) => s.update)
  const projects = useProjectStore((s) => s.projects)
  const loadProjects = useProjectStore((s) => s.load)
  const projectsReady = useProjectStore((s) => s.ready)
  const [adding, setAdding] = useState(searchParams.has('host'))
  const [newName, setNewName] = useState(searchParams.get('name') ?? '')
  const [newHost, setNewHost] = useState(searchParams.get('host') ?? '')
  const [newGroup, setNewGroup] = useState('')
  const [newProject, setNewProject] = useState('')
  const [groupDraft, setGroupDraft] = useState('')
  const [discovering, setDiscovering] = useState(false)
  const [found, setFound] = useState<FoundWled[]>([])
  const [message, setMessage] = useState('')
  const [color, setColor] = useState('#22D3EE')
  const [brightness, setBrightness] = useState(180)

  const strips = settings?.wledStrips ?? []
  const groups = settings?.wledGroups ?? []

  useEffect(() => {
    if (!projectsReady) void loadProjects()
  }, [projectsReady, loadProjects])
  const getStrips = (): WledStrip[] => useSettingsStore.getState().settings?.wledStrips ?? []
  const getGroups = (): WledGroup[] => useSettingsStore.getState().settings?.wledGroups ?? []

  const save = async (patch: Partial<Settings>): Promise<boolean> => {
    try {
      await updateSettings(patch)
      return true
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : t('wled.saveError'))
      return false
    }
  }

  const addStrip = async (host: string, name: string, groupId: string | null = null, projectId: string | null = null): Promise<void> => {
    const cleanHost = host.trim()
    const cleanName = name.trim()
    if (!cleanName || !cleanHost) { setMessage(t('wled.needNameIp')); return }
    const currentStrips = getStrips()
    if (currentStrips.some((strip) => strip.host === cleanHost)) { setMessage(t('wled.already')); return }
    if (currentStrips.length >= 50) { setMessage(t('wled.limit')); return }
    const next: WledStrip[] = [...currentStrips, {
      id: crypto.randomUUID(), name: cleanName, host: cleanHost, groupId, projectId, favorites: [], presets: []
    }]
    if (await save({ wledStrips: next })) {
      setMessage(t('wled.added').replace('{name}', cleanName))
      setNewName('')
      setNewHost('')
      setNewGroup('')
      setNewProject('')
      setAdding(false)
      setFound((items) => items.filter((item) => item.host !== cleanHost))
    }
  }

  const discover = async (): Promise<void> => {
    setDiscovering(true)
    setFound([])
    setMessage(t('wled.searchingMsg'))
    const result = await window.nexus.wled.discover()
    setDiscovering(false)
    if (!result.ok) { setMessage(result.error.message); return }
    const currentStrips = getStrips()
    const available = result.data.filter((device) => !currentStrips.some((strip) => strip.host === device.host))
    setFound(available)
    setMessage(available.length ? t('wled.foundCount').replace('{n}', String(available.length)) : t('wled.noneFound'))
  }

  const createGroup = async (): Promise<void> => {
    const name = groupDraft.trim()
    if (!name) return
    const currentGroups = getGroups()
    if (currentGroups.some((group) => group.name.toLocaleLowerCase() === name.toLocaleLowerCase())) {
      setMessage(t('wled.groupExists'))
      return
    }
    const next: WledGroup[] = [...currentGroups, { id: crypto.randomUUID(), name }]
    if (await save({ wledGroups: next })) { setGroupDraft(''); setMessage(t('wled.groupCreated').replace('{name}', name)) }
  }

  const renameStrip = async (id: string, name: string): Promise<void> => {
    const cleanName = name.trim()
    if (!cleanName) return
    const currentStrips = getStrips()
    const strip = currentStrips.find((item) => item.id === id)
    if (!strip || strip.name === cleanName) return
    await save({ wledStrips: currentStrips.map((item) => item.id === id ? { ...item, name: cleanName } : item) })
  }

  const assignGroup = async (id: string, groupId: string | null): Promise<void> => {
    const currentStrips = getStrips()
    await save({ wledStrips: currentStrips.map((strip) => strip.id === id ? { ...strip, groupId } : strip) })
  }

  const assignProject = async (id: string, projectId: string | null): Promise<void> => {
    const currentStrips = getStrips()
    await save({ wledStrips: currentStrips.map((strip) => strip.id === id ? { ...strip, projectId } : strip) })
  }

  const deleteStrip = async (id: string): Promise<void> => {
    const currentStrips = getStrips()
    const strip = currentStrips.find((item) => item.id === id)
    if (await save({ wledStrips: currentStrips.filter((item) => item.id !== id) })) setMessage(t('wled.stripDeleted').replace('{name}', strip?.name ?? 'WLED'))
  }

  const deleteGroup = async (id: string): Promise<void> => {
    const currentGroups = getGroups()
    const currentStrips = getStrips()
    const group = currentGroups.find((item) => item.id === id)
    const nextStrips = currentStrips.map((strip) => strip.groupId === id ? { ...strip, groupId: null } : strip)
    if (await save({ wledGroups: currentGroups.filter((item) => item.id !== id), wledStrips: nextStrips })) {
      setMessage(t('wled.groupDeleted').replace('{name}', group?.name ?? ''))
    }
  }

  const sendTo = async (targets: WledStrip[], command: { on?: boolean; brightness?: number; color?: string }): Promise<void> => {
    if (!targets.length) { setMessage(t('wled.noGroupTargets')); return }
    const payload = { ...command }
    if ((payload.color || payload.brightness !== undefined) && payload.on === undefined) payload.on = true
    const results = await Promise.all(targets.map(async (strip) => {
      const result = await window.nexus.wled.setState({ host: strip.host, ...payload })
      return { strip, result }
    }))
    const ok = results.filter((entry) => entry.result.ok)
    const failed = results.filter((entry) => !entry.result.ok)
    if (failed.length === 0) {
      setMessage(t('wled.commandSent').replace('{n}', String(ok.length)))
    } else {
      const details = failed.map((entry) => entry.strip.name + ': ' + (entry.result.ok ? '' : entry.result.error.message)).join(' | ')
      setMessage(t('wled.commandPartial').replace('{ok}', String(ok.length)).replace('{total}', String(targets.length)).replace('{details}', details))
    }
  }

  const saveFavorites = async (stripId: string, favorites: number[]): Promise<void> => {
    const currentStrips = getStrips()
    await save({ wledStrips: currentStrips.map((strip) => strip.id === stripId ? { ...strip, favorites } : strip) })
  }

  const savePresets = async (stripId: string, presets: WledPreset[]): Promise<void> => {
    const currentStrips = getStrips()
    await save({ wledStrips: currentStrips.map((strip) => strip.id === stripId ? { ...strip, presets } : strip) })
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('wled.title')}
        description={t('wled.subtitle')}
        action={
          <div className="flex gap-2">
            <Button variant="subtle" onClick={() => void discover()} disabled={discovering}>
              <Search size={15} className={discovering ? 'animate-pulse' : undefined} />
              {discovering ? t('wled.searching') : t('wled.detect')}
            </Button>
            <Button onClick={() => setAdding((value) => !value)}><Plus size={15} /> {t('wled.addStrip')}</Button>
          </div>
        }
      />

      {message ? <p role="status" className="text-sm text-muted">{message}</p> : null}

      {found.length > 0 ? (
        <Card>
          <CardHeader title={t('wled.foundTitle')} description={t('wled.foundDesc')} />
          <div className="divide-y divide-border">
            {found.map((device) => (
              <div key={device.host} className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div><p className="font-medium text-text">{device.name}</p><p className="text-xs text-muted">{device.host}{device.version ? ' - WLED ' + device.version : ''}</p></div>
                <Button variant="subtle" onClick={() => void addStrip(device.host, device.name)}><Plus size={14} /> {t('wled.add')}</Button>
              </div>
            ))}
          </div>
        </Card>
      ) : null}

      {adding ? (
        <Card>
          <CardHeader title={t('wled.addTitle')} description={t('wled.addDesc')} />
          <form className="flex flex-wrap items-end gap-3 p-4" onSubmit={(event) => { event.preventDefault(); void addStrip(newHost, newName, newGroup || null, newProject || null) }}>
            <label className="min-w-[180px] flex-1 text-xs text-muted">{t('wled.name')}<input required maxLength={60} value={newName} onChange={(event) => setNewName(event.target.value)} placeholder={t('wled.name')} className="mt-1 block w-full rounded border border-border bg-raised px-2 py-1.5 text-sm text-text" /></label>
            <label className="min-w-[180px] flex-1 text-xs text-muted">{t('wled.ip')}<input required value={newHost} onChange={(event) => setNewHost(event.target.value)} placeholder="192.168.1.40" className="mt-1 block w-full rounded border border-border bg-raised px-2 py-1.5 text-sm text-text" /></label>
            <label className="min-w-[160px] text-xs text-muted">{t('wled.group')}<select value={newGroup} onChange={(event) => setNewGroup(event.target.value)} className="mt-1 block w-full rounded border border-border bg-raised px-2 py-1.5 text-sm text-text"><option value="">{t('wled.noGroup')}</option>{groups.map((group) => <option key={group.id} value={group.id}>{group.name}</option>)}</select></label>
            <label className="min-w-[180px] text-xs text-muted">{t('wled.project')}<select value={newProject} onChange={(event) => setNewProject(event.target.value)} className="mt-1 block w-full rounded border border-border bg-raised px-2 py-1.5 text-sm text-text"><option value="">{t('wled.noProject')}</option>{projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select></label>
            <Button type="submit">{t('wled.add')}</Button>
            <Button type="button" variant="subtle" onClick={() => setAdding(false)}>{t('wled.cancel')}</Button>
          </form>
        </Card>
      ) : null}

      <Card>
        <CardHeader title={t('wled.groupsTitle')} description={t('wled.groupsDesc')} />
        <form className="flex gap-2 border-b border-border p-4" onSubmit={(event) => { event.preventDefault(); void createGroup() }}>
          <input value={groupDraft} onChange={(event) => setGroupDraft(event.target.value)} maxLength={60} placeholder={t('wled.groupName')} aria-label={t('wled.groupName')} className="min-w-0 flex-1 rounded border border-border bg-raised px-3 py-2 text-sm text-text" />
          <Button type="submit" variant="subtle" disabled={!groupDraft.trim()}><Users size={14} /> {t('wled.createGroup')}</Button>
        </form>
        {groups.length === 0 ? <p className="p-4 text-sm text-muted">{t('wled.noGroups')}</p> : (
          <div className="grid gap-3 p-4 lg:grid-cols-2">
            {groups.map((group) => {
              const members = strips.filter((strip) => strip.groupId === group.id)
              return <section key={group.id} className="space-y-3 rounded-lg border border-border bg-raised/20 p-4">
                <div className="flex items-center justify-between gap-2"><div><h3 className="font-medium text-text">{group.name}</h3><p className="text-xs text-muted">{t('wled.groupMembers').replace('{n}', String(members.length))}</p></div><button type="button" aria-label={t('wled.deleteGroup') + ' ' + group.name} title={t('wled.deleteGroup')} onClick={() => void deleteGroup(group.id)} className="rounded p-2 text-muted hover:bg-raised hover:text-danger"><Trash2 size={15} /></button></div>
                <div className="flex flex-wrap gap-2"><Button disabled={!members.length} onClick={() => void sendTo(members, { on: true })}>{t('wled.allOn')}</Button><Button variant="subtle" disabled={!members.length} onClick={() => void sendTo(members, { on: false })}>{t('wled.allOff')}</Button></div>
                <div className="flex flex-wrap items-end gap-4 border-t border-border pt-3">
                  <label className="text-xs text-muted">{t('wled.color')}<input aria-label={t('wled.color') + ' - ' + group.name} type="color" value={color} onChange={(event) => setColor(event.target.value)} className="ml-2 h-8 w-12 align-middle" /></label>
                  <Button variant="subtle" disabled={!members.length} onClick={() => void sendTo(members, { color })}>{t('wled.applyAll')}</Button>
                  <label className="min-w-[150px] flex-1 text-xs text-muted">{t('wled.brightness')} {brightness}<input aria-label={t('wled.brightness') + ' - ' + group.name} type="range" min="0" max="255" value={brightness} onChange={(event) => setBrightness(Number(event.target.value))} className="mt-1 block w-full" /></label>
                  <Button variant="subtle" disabled={!members.length} onClick={() => void sendTo(members, { brightness })}>{t('wled.setAll')}</Button>
                </div>
                <p className="text-xs text-muted">{members.length ? members.map((strip) => strip.name).join(' - ') : t('wled.noMembers')}</p>
              </section>
            })}
          </div>
        )}
      </Card>

      <Card>
        <CardHeader title={t('wled.myStrips')} description={t('wled.stripsCount').replace('{n}', String(strips.length))} />
        {strips.length === 0 ? <div className="p-6 text-center"><Lightbulb size={24} className="mx-auto mb-2 text-accent" /><p className="text-sm text-muted">{t('wled.noStrips')}</p></div> : (
          <div className="grid gap-3 p-4 xl:grid-cols-2">
            {strips.map((strip) => <WledStripCard key={strip.id} strip={strip} highlighted={strip.id === highlightedStripId} groups={groups} projects={projects} onRename={renameStrip} onAssign={assignGroup} onAssignProject={assignProject} onDelete={deleteStrip} onCommand={(command) => void sendTo([strip], command)} onSaveFavorites={saveFavorites} onSavePresets={savePresets} />)}
          </div>
        )}
      </Card>
    </div>
  )
}

function WledStripCard({
  strip, highlighted = false, groups, projects, onRename, onAssign, onAssignProject, onDelete, onCommand, onSaveFavorites, onSavePresets
}: {
  strip: WledStrip
  highlighted?: boolean
  groups: WledGroup[]
  projects: Array<{ id: string; name: string }>
  onRename: (id: string, name: string) => Promise<void>
  onAssign: (id: string, groupId: string | null) => Promise<void>
  onAssignProject: (id: string, projectId: string | null) => Promise<void>
  onDelete: (id: string) => Promise<void>
  onCommand: (command: { on?: boolean; brightness?: number; color?: string }) => void
  onSaveFavorites: (id: string, favorites: number[]) => Promise<void>
  onSavePresets: (id: string, presets: WledPreset[]) => Promise<void>
}): React.JSX.Element {
  const { t } = useI18n()
  const [presets, setPresets] = useState<WledPreset[]>(strip.presets)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [color, setColor] = useState('#22D3EE')
  const [brightness, setBrightness] = useState(180)

  const loadPresets = async (): Promise<void> => {
    setLoading(true)
    const result = await window.nexus.wled.getPresets({ host: strip.host })
    setLoading(false)
    if (!result.ok) {
      setPresets(strip.presets)
      setError(t('wled.presetsKeptLocal') + ' ' + result.error.message)
      return
    }
    setPresets(result.data.presets)
    setError(result.data.presets.length ? '' : t('wled.noPresets'))
    await onSavePresets(strip.id, result.data.presets)
  }

  const toggleFavorite = (id: number): void => {
    const favorites = strip.favorites.includes(id) ? strip.favorites.filter((item) => item !== id) : [...strip.favorites, id].sort((a, b) => a - b)
    void onSaveFavorites(strip.id, favorites)
  }

  const favoritePresets = presets.filter((preset) => strip.favorites.includes(preset.id))
  const otherPresets = presets.filter((preset) => !strip.favorites.includes(preset.id))

  return <section data-strip-id={strip.id} className={`space-y-3 rounded-lg border bg-raised/20 p-4 ${highlighted ? 'border-accent ring-2 ring-accent/40' : 'border-border'}`}>
    <div className="flex flex-wrap items-center gap-2">
      <input aria-label={t('wled.stripName') + ' ' + strip.name} defaultValue={strip.name} key={strip.id + strip.name} onBlur={(event) => { if (event.target.value !== strip.name) void onRename(strip.id, event.target.value) }} className="min-w-[150px] flex-1 rounded border border-border bg-raised px-2 py-1.5 font-medium text-text" />
      <span className="text-xs text-muted">{strip.host}</span>
      <button type="button" aria-label={t('wled.deleteStrip') + ' ' + strip.name} title={t('wled.deleteStrip')} onClick={() => void onDelete(strip.id)} className="rounded p-2 text-muted hover:bg-raised hover:text-danger"><Trash2 size={15} /></button>
    </div>
    <div className="grid gap-2 sm:grid-cols-2">
      <label className="block text-xs text-muted">{t('wled.group')}<select value={strip.groupId ?? ''} onChange={(event) => void onAssign(strip.id, event.target.value || null)} className="mt-1 block w-full rounded border border-border bg-raised px-2 py-1.5 text-sm text-text"><option value="">{t('wled.noGroup')}</option>{groups.map((group) => <option key={group.id} value={group.id}>{group.name}</option>)}</select></label>
      <label className="block text-xs text-muted">{t('wled.project')}<select value={strip.projectId ?? ''} onChange={(event) => void onAssignProject(strip.id, event.target.value || null)} className="mt-1 block w-full rounded border border-border bg-raised px-2 py-1.5 text-sm text-text"><option value="">{t('wled.noProject')}</option>{projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select></label>
    </div>
    <div className="flex flex-wrap gap-2"><Button onClick={() => onCommand({ on: true })}>{t("wled.on")}</Button><Button variant="subtle" onClick={() => onCommand({ on: false })}>{t("wled.off")}</Button></div>
    <div className="flex flex-wrap items-end gap-3 border-t border-border pt-3">
      <label className="text-xs text-muted">{t('wled.color')}<input aria-label={t('wled.color') + ' ' + strip.name} type="color" value={color} onChange={(event) => setColor(event.target.value)} className="ml-2 h-8 w-12 align-middle" /></label><Button variant="subtle" onClick={() => onCommand({ color })}>{t('wled.apply')}</Button>
      <label className="min-w-[150px] flex-1 text-xs text-muted">{t('wled.brightness')} {brightness}<input aria-label={t('wled.brightness') + ' ' + strip.name} type="range" min="0" max="255" value={brightness} onChange={(event) => setBrightness(Number(event.target.value))} className="mt-1 block w-full" /></label><Button variant="subtle" onClick={() => onCommand({ brightness })}>{t('wled.applyBrightness')}</Button>
    </div>
    <div className="space-y-4 border-t border-border pt-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h4 className="text-sm font-semibold text-text">{t("wled.presets")}</h4>
          <p className="mt-0.5 text-xs text-muted">{t("wled.presetsHint")}</p>
        </div>
        <Button variant="subtle" onClick={() => void loadPresets()} disabled={loading}>
          <RefreshCw size={14} className={loading ? 'animate-spin' : undefined} />
          {loading ? t('common.loading') : t('wled.loadPresets')}
        </Button>
      </div>

      {error ? <p role="status" className="text-xs text-muted">{error}</p> : null}

      {presets.length > 0 ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="min-w-0 rounded-lg border border-warning/25 bg-warning/5 p-3">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h5 className="text-sm font-semibold text-text">{t("wled.favorites")} <span className="text-xs font-normal text-muted">({favoritePresets.length})</span></h5>
            </div>
            {favoritePresets.length === 0 ? (
              <p className="rounded-md border border-dashed border-border px-3 py-5 text-center text-xs text-muted">{t('wled.noFavorites')}</p>
            ) : (
              <div className="grid gap-3">
                {favoritePresets.map((preset) => (
                  <div key={preset.id} className="flex min-w-0 items-stretch overflow-hidden rounded-lg border border-warning/30 bg-raised">
                    <button type="button" title={preset.name} onClick={() => void window.nexus.wled.applyPreset({ host: strip.host, presetId: preset.id })} className="min-h-20 min-w-0 flex-1 px-4 py-3 text-left text-base font-semibold leading-snug text-text hover:bg-warning/10">
                      <span className="block whitespace-normal break-words">{preset.name}</span>
                      <span className="mt-1 block text-xs font-normal text-muted">Preset #{preset.id}</span>
                    </button>
                    <button type="button" aria-label={t('wled.removeFavorite') + ' ' + preset.name} title={t('wled.removeFavorite')} onClick={() => toggleFavorite(preset.id)} className="shrink-0 border-l border-warning/20 px-3 text-warning hover:bg-warning/10">
                      <Star size={17} fill="currentColor" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="min-w-0 rounded-lg border border-border bg-raised/20 p-3">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h5 className="text-sm font-semibold text-text">{t("wled.otherPresets")} <span className="text-xs font-normal text-muted">({otherPresets.length})</span></h5>
            </div>
            {otherPresets.length === 0 ? (
              <p className="rounded-md border border-dashed border-border px-3 py-5 text-center text-xs text-muted">{t("wled.allFavorites")}</p>
            ) : (
              <div className="grid gap-3">
                {otherPresets.map((preset) => (
                  <div key={preset.id} className="flex min-w-0 items-stretch overflow-hidden rounded-lg border border-border bg-raised">
                    <button type="button" title={preset.name} onClick={() => void window.nexus.wled.applyPreset({ host: strip.host, presetId: preset.id })} className="min-h-20 min-w-0 flex-1 px-4 py-3 text-left text-base font-semibold leading-snug text-text hover:bg-accent-soft">
                      <span className="block whitespace-normal break-words">{preset.name}</span>
                      <span className="mt-1 block text-xs font-normal text-muted">Preset #{preset.id}</span>
                    </button>
                    <button type="button" aria-label={t('wled.addFavorite') + ' ' + preset.name} title={t('wled.addFavorite')} onClick={() => toggleFavorite(preset.id)} className="shrink-0 border-l border-border px-3 text-muted hover:bg-warning/10 hover:text-warning">
                      <Star size={17} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : null}
    </div>
  </section>
}
