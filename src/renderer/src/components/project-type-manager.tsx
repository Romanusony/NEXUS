import { useMemo, useState } from 'react'
import { Copy, Download, Pencil, Plus, Trash2, Upload } from 'lucide-react'
import { useI18n } from '../hooks/use-i18n'
import type { ProjectTypeDefinition } from '@shared/schemas/project-type'
import { PROJECT_ICONS } from '../lib/project-icons'
import { useProjectStore } from '../store/project-store'
import { ProjectTypeEditorModal } from '../components/project-type-editor-modal'
import { Badge, Button, Card } from '../components/ui'
import { ConfirmDialog } from '../components/confirm-dialog'

const BUILTIN_IDS = new Set(['weather-station', 'plant-watering', 'smart-light', 'energy-monitor', 'photo-frame', 'generic-sensor'])

export function ProjectTypeManager(): React.JSX.Element {
  const { t } = useI18n()
  const types = useProjectStore((s) => s.types)
  const duplicateType = useProjectStore((s) => s.duplicateType)
  const removeType = useProjectStore((s) => s.removeType)
  const exportType = useProjectStore((s) => s.exportType)
  const importType = useProjectStore((s) => s.importType)
  const load = useProjectStore((s) => s.load)

  const [editing, setEditing] = useState<ProjectTypeDefinition | null>(null)
  const [creating, setCreating] = useState(false)
  const [deleting, setDeleting] = useState<ProjectTypeDefinition | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)

  const sorted = useMemo(
    () => [...types].sort((a, b) => Number(BUILTIN_IDS.has(b.id)) - Number(BUILTIN_IDS.has(a.id)) || a.name.localeCompare(b.name, 'fr')),
    [types]
  )

  const run = async (id: string, fn: () => Promise<void>): Promise<void> => {
    setBusyId(id)
    setNotice(null)
    try {
      await fn()
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Action impossible.')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold">{t("projectType.titlePlural")}</h2>
          <p className="mt-1 text-xs text-muted">{t('projectType.subtitleFull')}</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="subtle" onClick={() => void run('import', async () => {
            const res = await importType()
            if (res.imported && res.type) { setNotice(`Type « ${res.type.name} » importé.`); await load(true) }
          })}>
            <Upload size={14} /> {t('projectType.import')}
          </Button>
          <Button variant="primary" onClick={() => setCreating(true)}>
            <Plus size={14} /> {t('projectType.new')}
          </Button>
        </div>
      </div>

      {notice ? <div className="rounded-lg border border-border bg-raised/60 px-3 py-2 text-xs text-muted">{notice}</div> : null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {sorted.map((type) => {
          const Icon = PROJECT_ICONS[type.icon]
          const builtin = BUILTIN_IDS.has(type.id)
          return (
            <Card key={type.id} className="p-4">
              <div className="flex items-start gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-raised text-accent">
                  <Icon size={17} strokeWidth={1.8} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="truncate text-xs font-medium">{type.name}</p>
                    <Badge tone={builtin ? 'neutral' : 'accent'}>{builtin ? 'Intégré' : 'Personnalisé'}</Badge>
                  </div>
                  <p className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-muted">{type.description || 'Aucune description.'}</p>
                  <p className="mt-1 text-[10px] text-muted">{type.metrics.length} métrique(s) · {type.commands.length} commande(s) · {type.settings?.length ?? 0} réglage(s)</p>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-1 border-t border-border pt-2">
                <button type="button" title={t('projectType.duplicate')} aria-label={`${t('projectType.duplicate')} ${type.name}`} disabled={busyId === type.id} onClick={() => void run(type.id, async () => { await duplicateType(type.id); setNotice(`Type « ${type.name} » dupliqué.`) })} className="rounded-lg p-2 text-muted hover:bg-raised hover:text-text disabled:opacity-50"><Copy size={14} /></button>
                <button type="button" title={t('projects.export')} aria-label={`${t('projects.export')} ${type.name}`} disabled={busyId === type.id} onClick={() => void run(type.id, async () => { const r = await exportType(type.id); if (r.exported && r.path) setNotice(`Type exporté vers ${r.path}`) })} className="rounded-lg p-2 text-muted hover:bg-raised hover:text-text disabled:opacity-50"><Download size={14} /></button>
                {!builtin ? (
                  <>
                    <button type="button" title={t('common.edit')} aria-label={`${t('common.edit')} ${type.name}`} onClick={() => setEditing(type)} className="rounded-lg p-2 text-muted hover:bg-raised hover:text-text"><Pencil size={14} /></button>
                    <button type="button" title={t('common.delete')} aria-label={`${t('common.delete')} ${type.name}`} onClick={() => setDeleting(type)} className="rounded-lg p-2 text-muted hover:bg-danger/10 hover:text-danger"><Trash2 size={14} /></button>
                  </>
                ) : null}
              </div>
            </Card>
          )
        })}
      </div>

      <ProjectTypeEditorModal open={creating} typeDef={null} onClose={() => setCreating(false)} onSaved={() => { setCreating(false); void load(true) }} />
      <ProjectTypeEditorModal open={editing !== null} typeDef={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); void load(true) }} />

      <ConfirmDialog
        open={deleting !== null}
        title={t('projectType.deleteTitle')}
        description={deleting ? `Le type « ${deleting.name} » sera supprimé. Les projets existants qui l'utilisent bloqueront la suppression.` : ''}
        onClose={() => setDeleting(null)}
        onConfirm={async () => {
          if (!deleting) return
          await removeType(deleting.id)
          setNotice(`Type « ${deleting.name} » supprimé.`)
          setDeleting(null)
        }}
      />
    </div>
  )
}
