import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import type { DeviceCreateInput, DeviceUpdateInput } from '@shared/schemas/project'
import type { DeviceRecord } from '@shared/types/project'
import { errorMessage } from '../lib/api'
import { useDeviceStore } from '../store/device-store'
import { useProjectStore } from '../store/project-store'
import { Field, FormError, Select, TextInput } from './form'
import { Modal } from './modal'
import { Button } from './ui'

interface DeviceFormState {
  name: string
  projectId: string
  mqttClientId: string
  ip: string
  mac: string
  model: string
  firmware: string
}

function initialState(device: DeviceRecord | null, presetProjectId: string): DeviceFormState {
  if (device) {
    return {
      name: device.name,
      projectId: device.projectId ?? '',
      mqttClientId: device.mqttClientId,
      ip: device.ip ?? '',
      mac: device.mac ?? '',
      model: device.model ?? '',
      firmware: device.firmware ?? ''
    }
  }

  return {
    name: '',
    projectId: presetProjectId,
    mqttClientId: '',
    ip: '',
    mac: '',
    model: '',
    firmware: ''
  }
}

const MQTT_CLIENT_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/

export function DeviceFormModal({
  open,
  device,
  presetProjectId = '',
  onClose,
  onSaved
}: {
  open: boolean
  device: DeviceRecord | null
  presetProjectId?: string
  onClose: () => void
  onSaved?: (device: DeviceRecord) => void
}): React.JSX.Element | null {
  if (!open) {
    return null
  }

  return (
    <DeviceFormContent
      key={device?.id ?? `new-${presetProjectId}`}
      device={device}
      presetProjectId={presetProjectId}
      onClose={onClose}
      onSaved={onSaved}
    />
  )
}

function DeviceFormContent({
  device,
  presetProjectId,
  onClose,
  onSaved
}: {
  device: DeviceRecord | null
  presetProjectId: string
  onClose: () => void
  onSaved?: (device: DeviceRecord) => void
}): React.JSX.Element {
  const projects = useProjectStore((state) => state.projects)
  const create = useDeviceStore((state) => state.create)
  const update = useDeviceStore((state) => state.update)
  const [form, setForm] = useState<DeviceFormState>(() => initialState(device, presetProjectId))
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const submit = async (event: React.FormEvent): Promise<void> => {
    event.preventDefault()
    setError(null)

    if (form.name.trim().length === 0) {
      setError("Le nom de l'appareil est requis.")
      return
    }
    if (!MQTT_CLIENT_ID_PATTERN.test(form.mqttClientId.trim())) {
      setError(
        'Identifiant MQTT invalide : lettres, chiffres, tirets et underscores uniquement (64 caractères max).'
      )
      return
    }

    setSaving(true)
    try {
      const payload = {
        name: form.name,
        projectId: form.projectId.length > 0 ? form.projectId : null,
        mqttClientId: form.mqttClientId.trim(),
        ip: form.ip.trim(),
        mac: form.mac.trim(),
        model: form.model.trim(),
        firmware: form.firmware.trim()
      }

      const saved = device
        ? await update(device.id, payload satisfies DeviceUpdateInput)
        : await create(payload satisfies DeviceCreateInput)

      onSaved?.(saved)
      onClose()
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
      title={device ? "Modifier l'appareil" : 'Ajouter un appareil'}
      description={
        device
          ? 'Ajustez les informations de cet appareil.'
          : 'Un appareil correspond à un ESP32 physique, rattaché ou non à un projet.'
      }
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose} disabled={saving}>
            Annuler
          </Button>
          <Button
            type="submit"
            form="device-form"
            variant="primary"
            disabled={saving}
            className="min-w-28"
          >
            {saving ? <Loader2 size={14} className="animate-spin" /> : null}
            {device ? 'Enregistrer' : "Ajouter l'appareil"}
          </Button>
        </>
      }
    >
      <form id="device-form" onSubmit={(event) => void submit(event)} className="space-y-4">
        {error ? <FormError>{error}</FormError> : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nom" required>
            <TextInput
              value={form.name}
              onChange={(event) => setForm((state) => ({ ...state, name: event.target.value }))}
              placeholder="ESP32 salon"
              maxLength={80}
              autoFocus
            />
          </Field>

          <Field label="Projet" hint="Un appareil peut rester non rattaché.">
            <Select
              value={form.projectId}
              onChange={(event) =>
                setForm((state) => ({ ...state, projectId: event.target.value }))
              }
            >
              <option value="">Aucun projet</option>
              {projects.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <Field
          label="Identifiant MQTT"
          hint="Unique. Doit être identique au clientId MQTT du firmware (topics nexus/v1/<identifiant>/…)."
          required
        >
          <TextInput
            value={form.mqttClientId}
            onChange={(event) =>
              setForm((state) => ({ ...state, mqttClientId: event.target.value }))
            }
            placeholder="esp32-salon-01"
            maxLength={64}
            spellCheck={false}
            className="font-mono"
          />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Adresse IP" hint="Facultatif, ex. 192.168.1.50">
            <TextInput
              value={form.ip}
              onChange={(event) => setForm((state) => ({ ...state, ip: event.target.value }))}
              placeholder="192.168.1.50"
              maxLength={45}
              spellCheck={false}
            />
          </Field>

          <Field label="Adresse MAC" hint="Facultatif, ex. A4:CF:12:34:56:78">
            <TextInput
              value={form.mac}
              onChange={(event) => setForm((state) => ({ ...state, mac: event.target.value }))}
              placeholder="A4:CF:12:34:56:78"
              maxLength={17}
              spellCheck={false}
              className="font-mono"
            />
          </Field>

          <Field label="Modèle" hint="Facultatif, ex. ESP32-WROOM-32">
            <TextInput
              value={form.model}
              onChange={(event) => setForm((state) => ({ ...state, model: event.target.value }))}
              placeholder="ESP32-WROOM-32"
              maxLength={80}
            />
          </Field>

          <Field label="Firmware" hint="Facultatif, ex. 1.0.0">
            <TextInput
              value={form.firmware}
              onChange={(event) => setForm((state) => ({ ...state, firmware: event.target.value }))}
              placeholder="1.0.0"
              maxLength={80}
            />
          </Field>
        </div>
      </form>
    </Modal>
  )
}
