import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import type { ProjectCreateInput, ProjectUpdateInput } from '@shared/schemas/project'
import type { ProjectIcon } from '@shared/schemas/project-type'
import type { ProjectRecord } from '@shared/types/project'
import { errorMessage } from '../lib/api'
import { PROJECT_ICON_OPTIONS, PROJECT_ICONS } from '../lib/project-icons'
import { useProjectStore } from '../store/project-store'
import { Field, FormError, Select, TextArea, TextInput } from './form'
import { Modal } from './modal'
import { Button } from './ui'
import { useI18n } from '../hooks/use-i18n'

interface ProjectFormState {
  name: string
  typeId: string
  description: string
  icon: ProjectIcon
}

function initialState(project: ProjectRecord | null, defaultTypeId: string): ProjectFormState {
  if (project) {
    return {
      name: project.name,
      typeId: project.typeId,
      description: project.description,
      icon: project.icon
    }
  }

  return { name: '', typeId: defaultTypeId, description: '', icon: 'cpu' }
}

export function ProjectFormModal({
  open,
  project,
  initialTypeId,
  onClose,
  onSaved
}: {
  open: boolean
  project: ProjectRecord | null
  initialTypeId?: string
  onClose: () => void
  onSaved?: (project: ProjectRecord) => void
}): React.JSX.Element | null {
  if (!open) {
    return null
  }

  return (
    <ProjectFormContent
      key={project?.id ?? `new-${initialTypeId ?? 'default'}`}
      project={project}
      initialTypeId={initialTypeId}
      onClose={onClose}
      onSaved={onSaved}
    />
  )
}

function ProjectFormContent({
  project,
  initialTypeId,
  onClose,
  onSaved
}: {
  project: ProjectRecord | null
  initialTypeId?: string
  onClose: () => void
  onSaved?: (project: ProjectRecord) => void
}): React.JSX.Element {
  const types = useProjectStore((state) => state.types)
  const create = useProjectStore((state) => state.create)
  const update = useProjectStore((state) => state.update)
  const [form, setForm] = useState<ProjectFormState>(() =>
    initialState(project, initialTypeId ?? '')
  )
  const [error, setError] = useState<string | null>(null)
  const { t } = useI18n()
  const [saving, setSaving] = useState(false)

  const submit = async (event: React.FormEvent): Promise<void> => {
    event.preventDefault()
    setError(null)

    if (form.name.trim().length === 0) {
      setError(t('project.nameRequired'))
      return
    }
    if (!project && !form.typeId) {
      setError('Choisissez un type de projet.')
      return
    }

    setSaving(true)
    try {
      const saved = project
        ? await update(project.id, {
            name: form.name,
            description: form.description,
            icon: form.icon
          } satisfies ProjectUpdateInput)
        : await create({
            name: form.name,
            typeId: form.typeId,
            description: form.description,
            icon: form.icon
          } satisfies ProjectCreateInput)

      onSaved?.(saved)
      onClose()
    } catch (cause) {
      setError(errorMessage(cause))
    } finally {
      setSaving(false)
    }
  }

  const selectedType = types.find((type) => type.id === form.typeId)

  return (
    <Modal
      open
      onClose={onClose}
      title={project ? t('project.editTitle') : t('projects.new')}
      description={
        project
          ? 'Renommez le projet ou ajustez sa présentation.'
          : 'Choisissez un modèle, puis personnalisez le nom.'
      }
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose} disabled={saving}>{t('common.cancel')}</Button>
          <Button
            type="submit"
            form="project-form"
            variant="primary"
            disabled={saving}
            className="min-w-28"
          >
            {saving ? <Loader2 size={14} className="animate-spin" /> : null}
            {project ? t('common.save') : t('projects.create')}
          </Button>
        </>
      }
    >
      <form id="project-form" onSubmit={(event) => void submit(event)} className="space-y-4">
        {error ? <FormError>{error}</FormError> : null}

        <Field label={t('projects.name')} required>
          <TextInput
            value={form.name}
            onChange={(event) => setForm((state) => ({ ...state, name: event.target.value }))}
            placeholder={t('project.namePlaceholder')}
            maxLength={80}
            autoFocus
          />
        </Field>

        <Field
          label={t('project.type')}
          hint={
            project
              ? t('projectForm.typeLocked')
              : selectedType?.description
          }
          required
        >
          <Select
            value={form.typeId}
            disabled={Boolean(project)}
            onChange={(event) => setForm((state) => ({ ...state, typeId: event.target.value }))}
          >
            {!project && <option value="">Choisir un type de projet</option>}
            {types.map((type) => (
              <option key={type.id} value={type.id}>
                {type.name} — {type.category}
              </option>
            ))}
          </Select>
        </Field>

        <Field label={t('project.description')} hint={t('project.descriptionHint')}>
          <TextArea
            value={form.description}
            onChange={(event) =>
              setForm((state) => ({ ...state, description: event.target.value }))
            }
            rows={3}
            maxLength={500}
            placeholder={t('project.descriptionPlaceholder')}
          />
        </Field>

        <Field label={t('project.icon')}>
          <div className="flex flex-wrap gap-2">
            {PROJECT_ICON_OPTIONS.map(({ value, icon: Icon }) => {
              const active = value === form.icon
              return (
                <button
                  key={value}
                  type="button"
                  aria-label={`${t('project.icon')} ${value}`}
                  aria-pressed={active}
                  onClick={() => setForm((state) => ({ ...state, icon: value }))}
                  className={`flex size-10 items-center justify-center rounded-lg border transition-colors ${
                    active
                      ? 'border-accent bg-accent-soft text-accent'
                      : 'border-border text-muted hover:text-text'
                  }`}
                >
                  <Icon size={18} strokeWidth={1.8} />
                </button>
              )
            })}
          </div>
        </Field>

        {selectedType && !project ? (
          <div className="rounded-lg border border-border bg-raised/60 px-3 py-2.5">
            <p className="flex items-center gap-2 text-xs font-medium">
              {(() => {
                const Icon = PROJECT_ICONS[selectedType.icon]
                return <Icon size={14} className="text-accent" />
              })()}
              {selectedType.name}
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-muted">
              {selectedType.metrics.length} métrique(s) · {selectedType.commands.length} commande(s)
              · {selectedType.widgets.length} widget(s) prévus
            </p>
          </div>
        ) : null}
      </form>
    </Modal>
  )
}
