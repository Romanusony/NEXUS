import { useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'
import type { DeviceCreateInput, DeviceUpdateInput } from '@shared/schemas/project'
import type { DeviceRecord } from '@shared/types/project'
import { errorMessage } from '../lib/api'
import { useDeviceStore } from '../store/device-store'
import { useProjectStore } from '../store/project-store'
import { Field, FormError, Select, TextInput } from './form'
import { Modal } from './modal'
import { Button } from './ui'
import { useI18n } from '../hooks/use-i18n'

interface DeviceFormState {
  name: string
  projectId: string
  transport: 'mqtt' | 'serial'
  mqttClientId: string
  serialPort: string
  serialBaud: string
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
      transport: device.transport,
      mqttClientId: device.mqttClientId,
      serialPort: device.serialPort ?? '',
      serialBaud: String(device.serialBaud ?? 115200),
      ip: device.ip ?? '',
      mac: device.mac ?? '',
      model: device.model ?? '',
      firmware: device.firmware ?? ''
    }
  }

  return {
    name: '',
    projectId: presetProjectId,
    transport: 'mqtt',
    mqttClientId: '',
    serialPort: '',
    serialBaud: '115200',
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
  const { t } = useI18n()
  const [saving, setSaving] = useState(false)
  const [serialPorts, setSerialPorts] = useState<
    Array<{ path: string; manufacturer: string | null }>
  >([])

  useEffect(() => {
    void window.nexus.devices.serialPorts().then((result) => {
      if (result.ok) setSerialPorts(result.data)
    })
  }, [])

  const submit = async (event: React.FormEvent): Promise<void> => {
    event.preventDefault()
    setError(null)

    if (form.name.trim().length === 0) {
      setError(t('deviceForm.nameRequired'))
      return
    }
    if (!MQTT_CLIENT_ID_PATTERN.test(form.mqttClientId.trim())) {
      setError(t('deviceForm.invalidMqttId'))
      return
    }

    setSaving(true)
    try {
      const payload = {
        name: form.name,
        projectId: form.projectId.length > 0 ? form.projectId : null,
        transport: form.transport,
        mqttClientId: form.mqttClientId.trim(),
        serialPort: form.serialPort.trim(),
        serialBaud: Number(form.serialBaud) as
          9600 | 19200 | 38400 | 57600 | 115200 | 230400 | 460800 | 921600,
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
      title={device ? t('deviceForm.titleEdit') : t('deviceForm.titleNew')}
      description={device ? t('deviceForm.editDescription') : t('deviceForm.createDescriptionFull')}
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose} disabled={saving}>
            {t('common.cancel')}
          </Button>
          <Button
            type="submit"
            form="device-form"
            variant="primary"
            disabled={saving}
            className="min-w-28"
          >
            {saving ? <Loader2 size={14} className="animate-spin" /> : null}
            {device ? t('common.save') : t('deviceForm.add')}
          </Button>
        </>
      }
    >
      <form id="device-form" onSubmit={(event) => void submit(event)} className="space-y-4">
        {error ? <FormError>{error}</FormError> : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('deviceForm.name')} required>
            <TextInput
              value={form.name}
              onChange={(event) => setForm((state) => ({ ...state, name: event.target.value }))}
              placeholder={t('deviceForm.namePh')}
              maxLength={80}
              autoFocus
            />
          </Field>

          <Field label={t('deviceForm.project')} hint={t('deviceForm.projectHint')}>
            <Select
              value={form.projectId}
              onChange={(event) =>
                setForm((state) => ({ ...state, projectId: event.target.value }))
              }
            >
              <option value="">{t('deviceForm.noneProject')}</option>
              {projects.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('deviceForm.connection')} hint={t('deviceForm.connectionHint')}>
            <Select
              value={form.transport}
              onChange={(event) =>
                setForm((state) => ({
                  ...state,
                  transport: event.target.value as 'mqtt' | 'serial'
                }))
              }
            >
              <option value="mqtt">{t('deviceForm.connMqtt')}</option>
              <option value="serial">{t('deviceForm.connUsb')}</option>
            </Select>
          </Field>
          <Field label={t('deviceForm.deviceId')} hint={t('deviceForm.deviceIdHint')} required>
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
        </div>

        {form.transport === 'serial' ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label={t('deviceForm.serialPort')}
              hint={t('deviceForm.serialPortHint')}
              required
            >
              <Select
                value={form.serialPort}
                onChange={(event) =>
                  setForm((state) => ({ ...state, serialPort: event.target.value }))
                }
              >
                <option value="">{t('deviceForm.selectPort')}</option>
                {serialPorts.map((port) => (
                  <option key={port.path} value={port.path}>
                    {port.path}
                    {port.manufacturer ? ` — ${port.manufacturer}` : ''}
                  </option>
                ))}
                {form.serialPort && !serialPorts.some((p) => p.path === form.serialPort) ? (
                  <option value={form.serialPort}>{form.serialPort}</option>
                ) : null}
              </Select>
            </Field>
            <Field label={t('deviceForm.baud')}>
              <Select
                value={form.serialBaud}
                onChange={(event) =>
                  setForm((state) => ({ ...state, serialBaud: event.target.value }))
                }
              >
                {[9600, 19200, 38400, 57600, 115200, 230400, 460800, 921600].map((b) => (
                  <option key={b} value={String(b)}>
                    {b}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('deviceForm.ip')} hint={t('deviceForm.ipHint')}>
            <TextInput
              value={form.ip}
              onChange={(event) => setForm((state) => ({ ...state, ip: event.target.value }))}
              placeholder="192.168.1.50"
              maxLength={45}
              spellCheck={false}
            />
          </Field>

          <Field label={t('deviceForm.mac')} hint={t('deviceForm.macHint')}>
            <TextInput
              value={form.mac}
              onChange={(event) => setForm((state) => ({ ...state, mac: event.target.value }))}
              placeholder="A4:CF:12:34:56:78"
              maxLength={17}
              spellCheck={false}
              className="font-mono"
            />
          </Field>

          <Field label={t('deviceForm.model')} hint={t('deviceForm.modelHint')}>
            <TextInput
              value={form.model}
              onChange={(event) => setForm((state) => ({ ...state, model: event.target.value }))}
              placeholder={t('deviceForm.boardPlaceholder')}
              maxLength={80}
            />
          </Field>

          <Field label={t('deviceForm.firmware')} hint={t('deviceForm.firmwareHint')}>
            <TextInput
              value={form.firmware}
              onChange={(event) => setForm((state) => ({ ...state, firmware: event.target.value }))}
              placeholder={t('deviceForm.firmwarePlaceholder')}
              maxLength={80}
            />
          </Field>
        </div>
      </form>
    </Modal>
  )
}
