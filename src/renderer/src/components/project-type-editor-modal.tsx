import type React from 'react'
import { useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { Loader2, Plus, Trash2 } from 'lucide-react'
import {
  projectTypeCreateSchema,
  type CommandDefinition,
  type MetricDefinition,
  type ProjectIcon,
  type ProjectTypeDefinition,
  type SettingDefinition,
  type TopicPattern
} from '@shared/schemas/project-type'
import { PROJECT_ICON_OPTIONS } from '../lib/project-icons'
import { errorMessage } from '../lib/api'
import { useProjectStore } from '../store/project-store'
import { Modal } from './modal'
import { Button } from './ui'
import { Field, FormError, Select, TextArea, TextInput } from './form'
import { useI18n } from '../hooks/use-i18n'

const WIDGET_OPTIONS: Array<{ value: string; labelKey: string }> = [
  { value: 'metric', labelKey: 'widget.type.metric' },
  { value: 'gauge', labelKey: 'widget.type.gauge' },
  { value: 'indicator', labelKey: 'widget.type.indicator' },
  { value: 'telemetry-chart', labelKey: 'widget.type.telemetryChart' },
  { value: 'table', labelKey: 'widget.type.table' },
  { value: 'command', labelKey: 'widget.type.command' },
  { value: 'device-status', labelKey: 'widget.type.deviceStatus' },
  { value: 'image', labelKey: 'widget.type.image' }
]

type Draft = {
  id: string
  version: number
  name: string
  description: string
  icon: ProjectIcon
  category: string
  page: 'generic'
  metrics: MetricDefinition[]
  commands: CommandDefinition[]
  settings: SettingDefinition[]
  topics: TopicPattern[]
  widgets: string[]
}

function emptyDraft(): Draft {
  return {
    id: '',
    version: 1,
    name: '',
    description: '',
    icon: 'cpu',
    category: 'Custom',
    page: 'generic',
    metrics: [],
    commands: [],
    settings: [],
    topics: [],
    widgets: ['metric', 'indicator']
  }
}

function fromType(t: ProjectTypeDefinition): Draft {
  return {
    id: t.id,
    version: t.version,
    name: t.name,
    description: t.description,
    icon: t.icon,
    category: t.category,
    page: 'generic',
    metrics: t.metrics.map((m) => ({ ...m })),
    commands: t.commands.map((c) => ({ ...c })),
    settings: (t.settings ?? []).map((s) => ({ ...s })),
    topics: (t.topics ?? []).map((x) => ({ ...x })),
    widgets: [...t.widgets]
  }
}

function slugify(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 49)
}

export function ProjectTypeEditorModal({
  open,
  typeDef,
  onClose,
  onSaved
}: {
  open: boolean
  typeDef: ProjectTypeDefinition | null
  onClose: () => void
  onSaved: () => void
}): React.JSX.Element | null {
  if (!open) return null
  return <Content key={typeDef?.id ?? 'new-type'} typeDef={typeDef} onClose={onClose} onSaved={onSaved} />
}

function Content({
  typeDef,
  onClose,
  onSaved
}: {
  typeDef: ProjectTypeDefinition | null
  onClose: () => void
  onSaved: () => void
}): React.JSX.Element {
  const { t } = useI18n()
  const createType = useProjectStore((s) => s.createType)
  const updateType = useProjectStore((s) => s.updateType)
  const [draft, setDraft] = useState<Draft>(() => (typeDef ? fromType(typeDef) : emptyDraft()))
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [autoId, setAutoId] = useState(!typeDef)

  const preview = useMemo(() => {
    const candidate = { ...draft, id: draft.id.trim(), name: draft.name.trim(), description: draft.description.trim(), category: draft.category.trim() }
    return projectTypeCreateSchema.safeParse(candidate)
  }, [draft])

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => ({ ...d, [key]: value }))

  const submit = async (e: FormEvent): Promise<void> => {
    e.preventDefault()
    setError(null)
    const parsed = projectTypeCreateSchema.safeParse({ ...draft, id: draft.id.trim(), name: draft.name.trim(), description: draft.description.trim(), category: draft.category.trim() })
    if (!parsed.success) {
      setError(parsed.error.issues.map((i) => i.message).join(' '))
      return
    }
    setSaving(true)
    try {
      if (typeDef) await updateType(typeDef.id, parsed.data)
      else await createType(parsed.data)
      onSaved()
    } catch (cause) {
      setError(errorMessage(cause))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={typeDef ? t('typeEditor.titleEdit') : t('typeEditor.titleNew')}
      description={t('typeEditor.desc')}
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose} disabled={saving}>{t('typeEditor.cancel')}</Button>
          <Button type="submit" form="project-type-form" variant="primary" disabled={saving}>
            {saving ? <Loader2 size={14} className="animate-spin" /> : null}
            {typeDef ? t('typeEditor.save') : t('typeEditor.createType')}
          </Button>
        </>
      }
    >
      <form id="project-type-form" onSubmit={(e) => void submit(e)} className="space-y-5">
        {error ? <FormError>{error}</FormError> : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('typeEditor.name')} required>
            <TextInput value={draft.name} onChange={(e) => {
              const name = e.target.value
              setDraft((d) => ({ ...d, name, id: autoId && !typeDef ? slugify(name) : d.id }))
            }} placeholder={t('typeEditor.namePh')} maxLength={60} autoFocus />
          </Field>
          <Field label={t('typeEditor.id')} required hint={typeDef ? t('typeEditor.idHintLocked') : t('typeEditor.idHint')}>
            <TextInput value={draft.id} disabled={!!typeDef} onChange={(e) => { setAutoId(false); set('id', e.target.value) }} maxLength={49} />
          </Field>
          <Field label={t('typeEditor.category')} required>
            <TextInput value={draft.category} onChange={(e) => set('category', e.target.value)} placeholder={t('typeEditor.categoryPh')} maxLength={40} />
          </Field>
          <Field label={t('typeEditor.version')}>
            <TextInput type="number" min={1} step={1} value={draft.version} onChange={(e) => set('version', Number(e.target.value))} />
          </Field>
        </div>

        <Field label={t('typeEditor.description')}>
          <TextArea value={draft.description} onChange={(e) => set('description', e.target.value)} rows={2} maxLength={300} placeholder={t('typeEditor.descriptionPh')} />
        </Field>

        <Field label={t('typeEditor.icon')}>
          <div className="flex flex-wrap gap-2">
            {PROJECT_ICON_OPTIONS.map(({ value, icon: Icon }) => {
              const active = value === draft.icon
              return (
                <button key={value} type="button" aria-label={`${t('typeEditor.icon')} ${value}`} aria-pressed={active} onClick={() => set('icon', value)}
                  className={`flex size-10 items-center justify-center rounded-lg border transition-colors ${active ? 'border-accent bg-accent-soft text-accent' : 'border-border text-muted hover:text-text'}`}>
                  <Icon size={18} strokeWidth={1.8} />
                </button>
              )
            })}
          </div>
        </Field>

        <Section title={t('typeEditor.metrics')} onAdd={() => set('metrics', [...draft.metrics, { key: '', label: '', unit: null, precision: 1 }])}>
          {draft.metrics.map((m, i) => (
            <Row key={i} onRemove={() => set('metrics', draft.metrics.filter((_, idx) => idx !== i))}>
              <TextInput placeholder={t('typeEditor.keyPh')} value={m.key} onChange={(e) => set('metrics', draft.metrics.map((x, idx) => idx === i ? { ...x, key: e.target.value } : x))} />
              <TextInput placeholder={t('typeEditor.labelPh')} value={m.label} onChange={(e) => set('metrics', draft.metrics.map((x, idx) => idx === i ? { ...x, label: e.target.value } : x))} />
              <TextInput placeholder={t('typeEditor.unitPh')} value={m.unit ?? ''} onChange={(e) => set('metrics', draft.metrics.map((x, idx) => idx === i ? { ...x, unit: e.target.value || null } : x))} />
              <TextInput type="number" min={0} max={4} placeholder={t('typeEditor.decimalsPh')} value={m.precision} onChange={(e) => set('metrics', draft.metrics.map((x, idx) => idx === i ? { ...x, precision: Number(e.target.value) } : x))} />
            </Row>
          ))}
        </Section>

        <Section title={t('typeEditor.commands')} onAdd={() => set('commands', [...draft.commands, { key: '', label: '', kind: 'action' }])}>
          {draft.commands.map((c, i) => (
            <Row key={i} onRemove={() => set('commands', draft.commands.filter((_, idx) => idx !== i))}>
              <TextInput placeholder={t('typeEditor.commandKeyPh')} value={c.key} onChange={(e) => set('commands', draft.commands.map((x, idx) => idx === i ? { ...x, key: e.target.value } : x))} />
              <TextInput placeholder={t('typeEditor.labelPh')} value={c.label} onChange={(e) => set('commands', draft.commands.map((x, idx) => idx === i ? { ...x, label: e.target.value } : x))} />
              <Select value={c.kind} onChange={(e) => set('commands', draft.commands.map((x, idx) => idx === i ? { ...x, kind: e.target.value as CommandDefinition['kind'] } : x))}>
                <option value="action">{t("typeEditor.kindAction")}</option>
                <option value="boolean">{t('typeEditor.kindBool')}</option>
                <option value="number">{t("typeEditor.kindNumber")}</option>
              </Select>
              <TextInput placeholder={t('typeEditor.unitPh')} value={c.unit ?? ''} onChange={(e) => set('commands', draft.commands.map((x, idx) => idx === i ? { ...x, unit: e.target.value || undefined } : x))} />
            </Row>
          ))}
        </Section>

        <Section title={t('typeEditor.settingsSection')} onAdd={() => set('settings', [...draft.settings, { key: '', label: '', kind: 'number' }])}>
          {draft.settings.map((s, i) => (
            <Row key={i} onRemove={() => set('settings', draft.settings.filter((_, idx) => idx !== i))}>
              <TextInput placeholder={t('typeEditor.settingKeyPh')} value={s.key} onChange={(e) => set('settings', draft.settings.map((x, idx) => idx === i ? { ...x, key: e.target.value } : x))} />
              <TextInput placeholder={t('typeEditor.labelPh')} value={s.label} onChange={(e) => set('settings', draft.settings.map((x, idx) => idx === i ? { ...x, label: e.target.value } : x))} />
              <Select value={s.kind} onChange={(e) => set('settings', draft.settings.map((x, idx) => idx === i ? { ...x, kind: e.target.value as SettingDefinition['kind'] } : x))}>
                <option value="number">{t("typeEditor.kindNumber")}</option>
                <option value="boolean">{t('typeEditor.kindBool')}</option>
                <option value="string">{t("typeEditor.kindText")}</option>
              </Select>
              <TextInput placeholder={t('typeEditor.unitPh')} value={s.unit ?? ''} onChange={(e) => set('settings', draft.settings.map((x, idx) => idx === i ? { ...x, unit: e.target.value || undefined } : x))} />
            </Row>
          ))}
        </Section>

        <Section title={t('typeEditor.topicsSection')} onAdd={() => set('topics', [...draft.topics, { key: '', label: '', suffix: '', direction: 'subscribe' }])}>
          {draft.topics.map((topic, i) => (
            <Row key={i} onRemove={() => set('topics', draft.topics.filter((_, idx) => idx !== i))}>
              <TextInput placeholder={t('typeEditor.keyPh')} value={topic.key} onChange={(e) => set('topics', draft.topics.map((x, idx) => idx === i ? { ...x, key: e.target.value } : x))} />
              <TextInput placeholder={t('typeEditor.labelPh')} value={topic.label} onChange={(e) => set('topics', draft.topics.map((x, idx) => idx === i ? { ...x, label: e.target.value } : x))} />
              <TextInput placeholder={t('typeEditor.suffixPh')} value={topic.suffix} onChange={(e) => set('topics', draft.topics.map((x, idx) => idx === i ? { ...x, suffix: e.target.value } : x))} />
              <Select value={topic.direction} onChange={(e) => set('topics', draft.topics.map((x, idx) => idx === i ? { ...x, direction: e.target.value as TopicPattern['direction'] } : x))}>
                <option value="subscribe">{t('typeEditor.subscribe')}</option>
                <option value="publish">{t('typeEditor.publish')}</option>
              </Select>
            </Row>
          ))}
        </Section>

        <div className="space-y-2">
          <p className="text-xs font-medium">{t("typeEditor.suggestedWidgets")}</p>
          <div className="flex flex-wrap gap-2">
            {WIDGET_OPTIONS.map((option) => {
              const active = draft.widgets.includes(option.value)
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => set('widgets', active ? draft.widgets.filter((w) => w !== option.value) : [...draft.widgets, option.value])}
                  className={`rounded-full border px-3 py-1 text-[11px] transition-colors ${active ? 'border-accent bg-accent-soft text-accent' : 'border-border text-muted hover:text-text'}`}
                >
                  {t(option.labelKey)}
                </button>
              )
            })}
          </div>
          <p className="text-[11px] text-muted">{t('typeEditor.suggestedWidgetsHint')}</p>
        </div>

        <div className="rounded-lg border border-border bg-raised/40 p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium">{t('typeEditor.previewValidation')}</p>
            <span className={`text-[11px] ${preview.success ? 'text-success' : 'text-danger'}`}>{preview.success ? 'DÃ©finition valide' : `${preview.error.issues.length} problÃ¨me(s)`}</span>
          </div>
          {!preview.success ? (
            <ul className="mt-2 list-disc space-y-1 pl-4 text-[11px] text-danger">
              {preview.error.issues.slice(0, 8).map((issue, i) => <li key={i}>{issue.message}</li>)}
            </ul>
          ) : (
            <p className="mt-2 text-[11px] text-muted">{draft.metrics.length} {t('typeEditor.metrics').toLowerCase()}, {draft.commands.length} {t('typeEditor.commands').toLowerCase()}, {draft.settings.length} {t('typeEditor.settingsSection').toLowerCase()}, {draft.topics.length} topics, {draft.widgets.length} widgets.</p>
          )}
        </div>
      </form>
    </Modal>
  )
}

function Section({ title, onAdd, children }: { title: string; onAdd: () => void; children: ReactNode }): React.JSX.Element {
  const { t } = useI18n()
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium">{title}</p>
        <Button type="button" variant="subtle" onClick={onAdd}><Plus size={13} /> {t("typeEditor.add")}</Button>
      </div>
      {children}
    </div>
  )
}

function Row({ children, onRemove }: { children: ReactNode; onRemove: () => void }): React.JSX.Element {
  const { t } = useI18n()
  return (
    <div className="grid gap-2 rounded-lg border border-border bg-base/40 p-2 sm:grid-cols-[1fr_1fr_1fr_1fr_auto]">
      {children}
      <button type="button" aria-label={t('typeEditor.removeLine')} onClick={onRemove} className="self-center rounded-lg p-2 text-muted hover:bg-danger/10 hover:text-danger">
        <Trash2 size={14} />
      </button>
    </div>
  )
}
