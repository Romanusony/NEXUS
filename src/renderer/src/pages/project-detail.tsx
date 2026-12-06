import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowLeft,
  CalendarClock,
  Cpu,
  Download,
  Pencil,
  Plus,
  Trash2,
  X
} from 'lucide-react'
import type { DeviceRecord } from '@shared/types/project'
import type { CommandDefinition, MetricDefinition } from '@shared/schemas/project-type'
import { deviceCapabilitiesSchema } from '@shared/schemas/mqtt'
import type { MqttDeviceConfig, MqttDeviceCredentials, TelemetryPoint } from '@shared/types/ipc'
import { PageHeader } from '../components/page-header'
import { ConfirmDialog } from '../components/confirm-dialog'
import { DeviceFormModal } from '../components/device-form-modal'
import { DeviceList } from '../components/device-list'
import { ProjectFormModal } from '../components/project-form-modal'
import { Badge, Button, Card, CardHeader, EmptyState } from '../components/ui'
import { PROJECT_ICONS } from '../lib/project-icons'
import { formatDateTime, formatRelativeTime } from '../lib/format'
import { useDeviceStore } from '../store/device-store'
import { useProjectStore } from '../store/project-store'
import { TelemetryChart } from '../components/telemetry-chart'

const METRIC_LABELS: Record<string, string> = {
  temperature: 'Température',
  humidity: 'Humidité',
  pressure: 'Pression',
  luminosity: 'Luminosité',
  soil_moisture: 'Humidité du sol',
  voltage: 'Tension',
  current: 'Courant',
  power: 'Puissance'
}

const METRIC_UNITS: Record<string, string> = {
  temperature: '°C',
  humidity: '%',
  pressure: 'hPa',
  luminosity: 'lx',
  soil_moisture: '%',
  voltage: 'V',
  current: 'A',
  power: 'W'
}

const WEATHER_CONFIG_DEFAULTS = {
  report_interval_seconds: 30,
  temperature_offset_c: 0,
  humidity_offset_pct: 0
}

function parseConfigDraft(draft: string): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(draft)
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {}
  } catch {
    return {}
  }
}

function telemetryValues(device: DeviceRecord): Record<string, number> {
  const telemetry = device.lastState?.telemetry
  if (!telemetry || typeof telemetry !== 'object' || Array.isArray(telemetry)) return {}
  return Object.fromEntries(
    Object.entries(telemetry).filter(
      (entry): entry is [string, number] => typeof entry[1] === 'number' && Number.isFinite(entry[1])
    )
  )
}

function deviceCapabilities(device: DeviceRecord) {
  const parsed = deviceCapabilitiesSchema.safeParse(device.lastState?.capabilities)
  return parsed.success ? parsed.data : null
}

function deviceMetrics(device: DeviceRecord, fallback: MetricDefinition[]): MetricDefinition[] {
  const capabilities = deviceCapabilities(device)
  return capabilities ? capabilities.metrics ?? [] : fallback
}

function deviceCommands(device: DeviceRecord, fallback: CommandDefinition[]): CommandDefinition[] {
  const capabilities = deviceCapabilities(device)
  return capabilities ? capabilities.commands ?? [] : fallback
}

function deviceWidgets(device: DeviceRecord, fallback: string[]) {
  const capabilities = deviceCapabilities(device)
  return capabilities ? capabilities.widgets ?? [] : fallback
}

async function imageFileToJpegBase64(file: File): Promise<string> {
  const image = await createImageBitmap(file)
  const canvas = document.createElement('canvas')
  canvas.width = 480
  canvas.height = 320
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Impossible de préparer cette image.')
  const scale = Math.max(canvas.width / image.width, canvas.height / image.height)
  const width = image.width * scale
  const height = image.height * scale
  context.fillStyle = '#000'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.drawImage(image, (canvas.width - width) / 2, (canvas.height - height) / 2, width, height)
  image.close()
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((result) => result ? resolve(result) : reject(new Error('Conversion JPEG impossible.')), 'image/jpeg', 0.88)
  )
  if (blob.size > 1_500 * 1024) throw new Error('La photo préparée dépasse la limite de 1,5 Mo.')
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Lecture de la photo impossible.'))
    reader.onerror = () => reject(new Error('Lecture de la photo impossible.'))
    reader.readAsDataURL(blob)
  })
  return dataUrl.slice(dataUrl.indexOf(',') + 1)
}

export function ProjectDetailPage(): React.JSX.Element {
  const { id = '' } = useParams()
  const navigate = useNavigate()

  const projects = useProjectStore((state) => state.projects)
  const types = useProjectStore((state) => state.types)
  const projectsReady = useProjectStore((state) => state.ready)
  const projectsError = useProjectStore((state) => state.error)
  const loadProjects = useProjectStore((state) => state.load)
  const removeProject = useProjectStore((state) => state.remove)
  const exportProject = useProjectStore((state) => state.exportProject)

  const devices = useDeviceStore((state) => state.devices)
  const devicesReady = useDeviceStore((state) => state.ready)
  const devicesError = useDeviceStore((state) => state.error)
  const loadDevices = useDeviceStore((state) => state.load)
  const applyMqttUpdate = useDeviceStore((state) => state.applyMqttUpdate)
  const removeDevice = useDeviceStore((state) => state.remove)

  const [editOpen, setEditOpen] = useState(false)
  const [deviceFormOpen, setDeviceFormOpen] = useState(false)
  const [editingDevice, setEditingDevice] = useState<DeviceRecord | null>(null)
  const [deletingDevice, setDeletingDevice] = useState<DeviceRecord | null>(null)
  const [deletingProject, setDeletingProject] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [commandValues, setCommandValues] = useState<Record<string, string>>({})
  const [busyCommand, setBusyCommand] = useState<string | null>(null)
  const [provisioningDevice, setProvisioningDevice] = useState<string | null>(null)
  const [provisionedCredentials, setProvisionedCredentials] =
    useState<MqttDeviceCredentials | null>(null)
  const [provisionError, setProvisionError] = useState<string | null>(null)
  const [deviceConfigs, setDeviceConfigs] = useState<Record<string, MqttDeviceConfig>>({})
  const [configDrafts, setConfigDrafts] = useState<Record<string, string>>({})
  const [savingConfig, setSavingConfig] = useState<string | null>(null)
  const [configError, setConfigError] = useState<string | null>(null)
  const [history, setHistory] = useState<Record<string, TelemetryPoint[]>>({})
  const [historyRange, setHistoryRange] = useState<6 | 24 | 168>(24)
  const [photosByDevice, setPhotosByDevice] = useState<Record<string, Array<{ name: string; size: number }>>>({})
  const [photoPreview, setPhotoPreview] = useState<Record<string, string>>({})
  const [photoBusy, setPhotoBusy] = useState<string | null>(null)
  const [photoError, setPhotoError] = useState<string | null>(null)

  useEffect(() => {
    void loadProjects()
    void loadDevices()
  }, [loadProjects, loadDevices])

  const project = projects.find((item) => item.id === id) ?? null
  const projectDevices = devices.filter((device) => device.projectId === id)
  const photoDevices = projectDevices.filter((device) => deviceCapabilities(device)?.widgets?.includes('photo-frame'))
  const photoDeviceIds = photoDevices.map((device) => device.id).join(',')
  const type = types.find((item) => item.id === project?.typeId) ?? null
  const hasWeatherTelemetry = projectDevices.some((device) => {
    const metrics = telemetryValues(device)
    return 'temperature' in metrics && 'humidity' in metrics
  })
  const showWeatherSettings = type?.id === 'weather-station' || hasWeatherTelemetry
  const projectDeviceIds = projectDevices.map((device) => device.id).join(',')

  useEffect(() => {
    for (const deviceId of photoDeviceIds ? photoDeviceIds.split(',') : []) {
      void window.nexus.photos.list(deviceId).then((result) => {
        if (result.ok) setPhotosByDevice((current) => ({ ...current, [deviceId]: result.data }))
        else setPhotoError(result.error.message)
      })
    }
  }, [photoDeviceIds])

  useEffect(() => {
    const deviceIds = projectDeviceIds ? projectDeviceIds.split(',') : []
    const refresh = (deviceId: string): void => {
      void window.nexus.mqtt.getDeviceConfig(deviceId).then((result) => {
        if (!result.ok) return
        setDeviceConfigs((current) => ({ ...current, [deviceId]: result.data }))
        setConfigDrafts((current) =>
          deviceId in current &&
          !(type?.id === 'weather-station' && result.data.revision === 0 && current[deviceId]?.trim() === '{}')
            ? current
            : {
                ...current,
                [deviceId]: JSON.stringify(
                  Object.keys(result.data.settings).length > 0
                    ? result.data.settings
                    : type?.id === 'weather-station'
                      ? WEATHER_CONFIG_DEFAULTS
                      : {},
                  null,
                  2
                )
              }
        )
      })
    }
    const refreshHistory = (deviceId: string): void => {
      void window.nexus.history.getDevice(deviceId, historyRange).then((result) => {
        if (result.ok) setHistory((current) => ({ ...current, [deviceId]: result.data }))
      })
    }
    deviceIds.forEach((deviceId) => {
      refresh(deviceId)
      refreshHistory(deviceId)
    })
    const unsubscribe = window.nexus.mqtt.onDeviceUpdate((device) => {
      if (deviceIds.includes(device.id)) {
        applyMqttUpdate(device)
        refresh(device.id)
        refreshHistory(device.id)
      }
    })
    return unsubscribe
  }, [projectDeviceIds, historyRange, type?.id, applyMqttUpdate])

  const handleExport = async (): Promise<void> => {
    if (!project) {
      return
    }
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

  const sendCommand = async (
    device: DeviceRecord,
    command: string,
    args: Record<string, unknown> = {}
  ): Promise<void> => {
    const key = `${device.id}:${command}:${JSON.stringify(args)}`
    setBusyCommand(key)
    setNotice(null)
    try {
      const result = await window.nexus.mqtt.sendCommand({
        deviceId: device.mqttClientId,
        command,
        args
      })
      if (!result.ok) throw new Error(result.error.message)
      setNotice(
        result.data.ok
          ? `Commande « ${command} » acquittée par ${device.name}.`
          : `Commande « ${command} » refusée : ${result.data.error ?? 'erreur de l’appareil'}`
      )
    } catch (cause) {
      setNotice(cause instanceof Error ? cause.message : 'La commande MQTT a échoué.')
    } finally {
      setBusyCommand(null)
    }
  }

  const provisionDevice = async (device: DeviceRecord): Promise<void> => {
    setProvisioningDevice(device.id)
    setProvisionError(null)
    setProvisionedCredentials(null)
    try {
      const result = await window.nexus.mqtt.provisionDevice(device.id)
      if (!result.ok) throw new Error(result.error.message)
      setProvisionedCredentials(result.data)
    } catch (cause) {
      setProvisionError(
        cause instanceof Error ? cause.message : 'Impossible de générer les identifiants MQTT.'
      )
    } finally {
      setProvisioningDevice(null)
    }
  }

  const saveDeviceConfig = async (device: DeviceRecord): Promise<void> => {
    setSavingConfig(device.id)
    setConfigError(null)
    try {
      const settings: unknown = JSON.parse(configDrafts[device.id] ?? '{}')
      if (!settings || typeof settings !== 'object' || Array.isArray(settings)) {
        throw new Error('La configuration doit être un objet JSON.')
      }
      const result = await window.nexus.mqtt.setDeviceConfig({
        deviceId: device.id,
        settings: settings as Record<string, string | number | boolean>
      })
      if (!result.ok) throw new Error(result.error.message)
      setDeviceConfigs((current) => ({ ...current, [device.id]: result.data }))
      setConfigError(
        `Configuration ${result.data.revision} publiée pour ${device.name}. En attente de l’ESP32.`
      )
    } catch (cause) {
      setConfigError(cause instanceof Error ? cause.message : 'La configuration MQTT est invalide.')
    } finally {
      setSavingConfig(null)
    }
  }

  const updateWeatherSetting = (deviceId: string, key: string, value: string): void => {
    setConfigDrafts((current) => {
      const settings = parseConfigDraft(current[deviceId] ?? '{}')
      return {
        ...current,
        [deviceId]: JSON.stringify({ ...settings, [key]: Number(value) }, null, 2)
      }
    })
  }

  const refreshPhotos = async (deviceId: string): Promise<void> => {
    const result = await window.nexus.photos.list(deviceId)
    if (!result.ok) throw new Error(result.error.message)
    setPhotosByDevice((current) => ({ ...current, [deviceId]: result.data }))
  }

  const previewPhoto = async (deviceId: string, name: string): Promise<void> => {
    setPhotoBusy(`${deviceId}:preview:${name}`)
    setPhotoError(null)
    try {
      const result = await window.nexus.photos.preview(deviceId, name)
      if (!result.ok) throw new Error(result.error.message)
      setPhotoPreview((current) => ({ ...current, [deviceId]: `data:${result.data.mime};base64,${result.data.base64}` }))
    } catch (cause) {
      setPhotoError(cause instanceof Error ? cause.message : 'Aperçu impossible.')
    } finally {
      setPhotoBusy(null)
    }
  }

  const uploadPhoto = async (deviceId: string, file?: File): Promise<void> => {
    if (!file) return
    setPhotoBusy(`${deviceId}:upload`)
    setPhotoError(null)
    try {
      const jpegBase64 = await imageFileToJpegBase64(file)
      const result = await window.nexus.photos.upload(deviceId, jpegBase64)
      if (!result.ok) throw new Error(result.error.message)
      await refreshPhotos(deviceId)
      setNotice(`Photo « ${result.data.name} » envoyée au cadre.`)
    } catch (cause) {
      setPhotoError(cause instanceof Error ? cause.message : 'Envoi de la photo impossible.')
    } finally {
      setPhotoBusy(null)
    }
  }

  const deletePhoto = async (deviceId: string, name: string): Promise<void> => {
    if (!window.confirm(`Supprimer définitivement « ${name} » de la carte SD du cadre ?`)) return
    setPhotoBusy(`${deviceId}:delete:${name}`)
    setPhotoError(null)
    try {
      const result = await window.nexus.photos.delete(deviceId, name)
      if (!result.ok) throw new Error(result.error.message)
      setPhotoPreview((current) => ({ ...current, [deviceId]: '' }))
      await refreshPhotos(deviceId)
      setNotice(`Photo « ${name} » supprimée du cadre.`)
    } catch (cause) {
      setPhotoError(cause instanceof Error ? cause.message : 'Suppression impossible.')
    } finally {
      setPhotoBusy(null)
    }
  }

  if (!projectsReady) {
    if (projectsError) {
      return (
        <Card>
          <EmptyState
            icon={AlertTriangle}
            title="Impossible de charger le projet"
            description={projectsError}
            action={
              <Button variant="primary" onClick={() => void loadProjects(true)}>
                Réessayer
              </Button>
            }
          />
        </Card>
      )
    }

    return (
      <div className="flex items-center gap-2 text-sm text-muted">
        <span className="size-2 animate-pulse rounded-full bg-accent" />
        Chargement du projet…
      </div>
    )
  }

  if (!project) {
    return (
      <Card>
        <EmptyState
          icon={Cpu}
          title="Projet introuvable"
          description="Ce projet n'existe plus ou a été supprimé. Revenez à la liste des projets pour continuer."
          action={
            <Button variant="primary" onClick={() => navigate('/projects')}>
              <ArrowLeft size={15} />
              Retour aux projets
            </Button>
          }
        />
      </Card>
    )
  }

  const Icon = PROJECT_ICONS[project.icon]

  return (
    <div className="space-y-6">
      <Link
        to="/projects"
        className="inline-flex items-center gap-1.5 text-xs text-muted transition-colors hover:text-text"
      >
        <ArrowLeft size={14} />
        Tous les projets
      </Link>

      <PageHeader
        title={project.name}
        description={project.description || 'Aucune description.'}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="subtle" onClick={() => void handleExport()}>
              <Download size={15} />
              Exporter
            </Button>
            <Button variant="subtle" onClick={() => setEditOpen(true)}>
              <Pencil size={15} />
              Modifier
            </Button>
            <Button variant="primary" onClick={() => setDeviceFormOpen(true)}>
              <Plus size={15} />
              Ajouter un appareil
            </Button>
          </div>
        }
      />

      {projectsError || devicesError ? (
        <div className="rounded-lg border border-danger/30 bg-danger/10 px-4 py-3 text-xs text-danger">
          {projectsError ?? devicesError}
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

      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="flex items-center gap-3 p-4">
          <span className="flex size-10 items-center justify-center rounded-lg bg-accent-soft text-accent">
            <Icon size={19} strokeWidth={1.8} />
          </span>
          <div>
            <p className="text-[11px] tracking-wide text-muted uppercase">Type</p>
            <p className="text-sm font-medium">{type?.name ?? project.typeId}</p>
          </div>
        </Card>

        <Card className="flex items-center gap-3 p-4">
          <span className="flex size-10 items-center justify-center rounded-lg bg-raised text-accent">
            <Cpu size={19} strokeWidth={1.8} />
          </span>
          <div>
            <p className="text-[11px] tracking-wide text-muted uppercase">Appareils</p>
            <p className="text-sm font-medium">{projectDevices.length}</p>
          </div>
        </Card>

        <Card className="flex items-center gap-3 p-4">
          <span className="flex size-10 items-center justify-center rounded-lg bg-raised text-accent">
            <CalendarClock size={19} strokeWidth={1.8} />
          </span>
          <div>
            <p className="text-[11px] tracking-wide text-muted uppercase">Modifié</p>
            <p className="text-sm font-medium">{formatRelativeTime(project.updatedAt)}</p>
          </div>
        </Card>
      </div>

      <Card>
        <CardHeader
          title="Appareils du projet"
          description="Les appareils rattachés à ce projet et leur présence MQTT en temps réel."
          action={
            <Button variant="subtle" onClick={() => setDeviceFormOpen(true)}>
              <Plus size={14} />
              Ajouter
            </Button>
          }
        />
        {!devicesReady && projectDevices.length === 0 ? (
          <p className="px-5 py-6 text-xs text-muted">Chargement des appareils…</p>
        ) : projectDevices.length === 0 ? (
          <EmptyState
            icon={Cpu}
            title="Aucun appareil dans ce projet"
            description="Ajoutez un ESP32 pour préparer sa connexion au broker local. Vous pourrez aussi le rattacher depuis la page Appareils."
            action={
              <Button variant="primary" onClick={() => setDeviceFormOpen(true)}>
                <Plus size={15} />
                Ajouter un appareil
              </Button>
            }
          />
        ) : (
          <DeviceList
            devices={projectDevices}
            onEdit={(device) => {
              setEditingDevice(device)
              setDeviceFormOpen(true)
            }}
            onDelete={(device) => setDeletingDevice(device)}
          />
        )}
      </Card>

      {projectDevices.length > 0 ? (
        <Card>
          <CardHeader
            title="Accès MQTT des appareils"
            description="Chaque appareil reçoit son propre compte, limité à ses topics MQTT."
          />
          <div className="space-y-3 px-5 py-4">
            <p className="text-xs leading-relaxed text-muted">
              Générer à nouveau un accès remplace son mot de passe précédent. Copie le nouveau mot
              de passe dans le firmware de l’appareil ; NEXUS ne le conserve pas en clair et ne
              pourra pas le réafficher.
            </p>
            {provisionError ? <p className="text-xs text-danger">{provisionError}</p> : null}
            {projectDevices.map((device) => (
              <div
                key={device.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-raised/50 px-3 py-2.5"
              >
                <div>
                  <p className="text-xs font-medium">{device.name}</p>
                  <p className="mt-0.5 font-mono text-[11px] text-muted">
                    Utilisateur : {device.mqttClientId}
                  </p>
                </div>
                <Button
                  disabled={provisioningDevice !== null}
                  onClick={() => void provisionDevice(device)}
                >
                  {provisioningDevice === device.id ? 'Génération…' : 'Créer / renouveler l’accès'}
                </Button>
              </div>
            ))}
            {provisionedCredentials ? (
              <div className="space-y-2 rounded-lg border border-accent/30 bg-accent-soft/30 p-3 text-xs">
                <p className="font-medium text-accent">
                  Accès créé pour {provisionedCredentials.mqttClientId}
                </p>
                <p>
                  Broker :{' '}
                  <code className="font-mono">
                    {provisionedCredentials.host}:{provisionedCredentials.port}
                  </code>
                </p>
                <p>
                  Mot de passe :{' '}
                  <code className="select-all break-all font-mono">
                    {provisionedCredentials.password}
                  </code>
                </p>
              </div>
            ) : null}
          </div>
        </Card>
      ) : null}

      {projectDevices.length > 0 ? (
        <Card>
          <CardHeader
            title={showWeatherSettings ? 'Réglages de la station météo' : 'Configuration des appareils'}
            description={showWeatherSettings
              ? 'Réglez la fréquence des mesures et les corrections du capteur, puis publiez la configuration.'
              : 'Publiez une configuration versionnée ; l’ESP32 confirme la révision réellement appliquée sur nexus/v1/<id>/config/state.'}
          />
          <div className="space-y-4 px-5 py-4">
            {configError ? <p className="text-xs text-muted">{configError}</p> : null}
            {projectDevices.map((device) => {
              const config = deviceConfigs[device.id]
              return (
                <div key={device.id} className="space-y-2 rounded-lg border border-border p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-medium">{device.name}</span>
                    <Badge tone={config?.inSync ? 'success' : 'neutral'}>
                      {config?.inSync
                        ? `Appliquée · révision ${config.revision}`
                        : `Désirée ${config?.revision ?? 0} · appliquée ${config?.appliedRevision ?? '—'}`}
                    </Badge>
                  </div>
                  {showWeatherSettings ? (
                    <div className="grid gap-3 sm:grid-cols-3">
                      {[
                        { key: 'report_interval_seconds', label: 'Intervalle des mesures (secondes)', min: 1, max: 3600, step: 1 },
                        { key: 'temperature_offset_c', label: 'Correction température (°C)', min: -50, max: 50, step: 0.1 },
                        { key: 'humidity_offset_pct', label: 'Correction humidité (%)', min: -100, max: 100, step: 0.1 }
                      ].map((setting) => {
                        const configSettings = parseConfigDraft(configDrafts[device.id] ?? '{}')
                        const fallback = WEATHER_CONFIG_DEFAULTS[setting.key as keyof typeof WEATHER_CONFIG_DEFAULTS]
                        const value = configSettings[setting.key]
                        return (
                          <label key={setting.key} className="flex flex-col gap-1 text-[11px] text-muted">
                            {setting.label}
                            <input
                              aria-label={`${setting.label} pour ${device.name}`}
                              type="number"
                              min={setting.min}
                              max={setting.max}
                              step={setting.step}
                              value={typeof value === 'number' ? value : fallback}
                              onChange={(event) => updateWeatherSetting(device.id, setting.key, event.target.value)}
                              className="rounded-md border border-border bg-base px-2.5 py-2 text-xs text-primary outline-none focus:border-accent"
                            />
                          </label>
                        )
                      })}
                    </div>
                  ) : (
                    <textarea
                      aria-label={`Configuration MQTT de ${device.name}`}
                      className="min-h-28 w-full rounded-md border border-border bg-base px-3 py-2 font-mono text-xs text-primary outline-none focus:border-accent"
                      spellCheck={false}
                      value={configDrafts[device.id] ?? '{}'}
                      onChange={(event) =>
                        setConfigDrafts((current) => ({ ...current, [device.id]: event.target.value }))
                      }
                    />
                  )}
                  <div className="flex justify-end">
                    <Button
                      disabled={savingConfig !== null}
                      onClick={() => void saveDeviceConfig(device)}
                    >
                      {savingConfig === device.id ? 'Publication…' : 'Publier la configuration'}
                    </Button>
                  </div>
                </div>
              )
            })}
          </div>
        </Card>
      ) : null}

      {type ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader
              title="Mesures en direct"
              description="Dernières valeurs reçues par MQTT. Les mesures sans donnée restent vides jusqu’à leur première publication."
            />
            <div className="space-y-4 px-5 py-4">
              {projectDevices.length === 0 ? (
                <p className="text-xs text-muted">Ajoute un appareil au projet pour recevoir ses mesures.</p>
              ) : (
                projectDevices.map((device) => {
                  const values = telemetryValues(device)
                  const receivedAt = device.lastState?.receivedAt
                  const metricKeys = [
                    ...deviceMetrics(device, type.metrics).map((metric) => metric.key),
                    ...Object.keys(values).filter((key) => !deviceMetrics(device, type.metrics).some((metric) => metric.key === key))
                  ]
                  return (
                    <div key={device.id} className="space-y-2 border-b border-border pb-4 last:border-0 last:pb-0">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <p className="text-xs font-medium">{device.name}</p>
                        <p className="text-[11px] text-muted">
                          {typeof receivedAt === 'number'
                            ? `Mesure reçue ${formatRelativeTime(receivedAt)}`
                            : 'En attente de télémétrie'}
                        </p>
                      </div>
                      {metricKeys.length === 0 ? (
                        <p className="text-xs text-muted">
                          Aucune métrique déclarée ni reçue pour cet appareil.
                        </p>
                      ) : (
                        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
                          {metricKeys.map((key) => {
                            const definition = deviceMetrics(device, type.metrics).find((metric) => metric.key === key)
                            const value = values[key]
                            const label = definition?.label ?? METRIC_LABELS[key] ?? key.replaceAll('_', ' ')
                            const unit = definition?.unit ?? METRIC_UNITS[key] ?? ''
                            const precision = definition?.precision ?? (key === 'temperature' || key === 'humidity' ? 1 : 0)
                            return (
                              <div key={key} className="rounded-lg border border-border bg-raised/40 px-3 py-2.5">
                                <p className="text-[11px] text-muted">{label}</p>
                                <p className="mt-1 text-lg font-semibold tabular-nums text-primary">
                                  {typeof value === 'number' ? value.toFixed(precision) : '—'}
                                  {typeof value === 'number' && unit ? <span className="ml-1 text-xs font-medium text-muted">{unit}</span> : null}
                                </p>
                              </div>
                            )
                          })}
                        </div>
                      )}
                    </div>
                  )
                })
              )}
            </div>
          </Card>

          <Card>
            <CardHeader
              title="Commandes et widgets"
              description="Chaque appareil annonce ses propres commandes et mesures. Les commandes attendent un acquittement MQTT."
            />
            <div className="space-y-4 px-5 py-4">
              <div className="flex flex-wrap gap-2">
                {[...new Map(projectDevices.flatMap((device) => deviceCommands(device, type.commands)).map((command) => [command.key, command])).values()].map((command) => (
                  <Badge key={command.key} tone="accent">{command.label}</Badge>
                ))}
                {[...new Set(projectDevices.flatMap((device) => deviceWidgets(device, type.widgets)))].map((widget) => (
                  <Badge key={widget} tone="neutral">
                    {widget}
                  </Badge>
                ))}
                {projectDevices.every((device) => deviceCommands(device, type.commands).length === 0) && projectDevices.every((device) => deviceWidgets(device, type.widgets).length === 0) ? (
                  <p className="text-xs text-muted">Aucune capacité déclarée.</p>
                ) : null}
              </div>
              {projectDevices.some((device) => deviceCommands(device, type.commands).length > 0) ? (
                <div className="space-y-3 border-t border-border pt-4">
                  {projectDevices.map((device) => (
                    <div key={device.id} className="flex flex-wrap items-center gap-2">
                      <span className="min-w-36 text-xs font-medium">{device.name}</span>
                      {deviceCommands(device, type.commands).map((command) => {
                        const key = `${device.id}:${command.key}`
                        if (command.kind === 'boolean') {
                          return (
                            <span key={command.key} className="inline-flex gap-1">
                              {[true, false].map((value) => {
                                const requestKey = `${device.id}:${command.key}:${JSON.stringify({ value })}`
                                return (
                                  <Button
                                    key={String(value)}
                                    disabled={busyCommand !== null}
                                    onClick={() => void sendCommand(device, command.key, { value })}
                                  >
                                    {busyCommand === requestKey
                                      ? 'Envoi…'
                                      : `${command.label} · ${value ? 'Activer' : 'Désactiver'}`}
                                  </Button>
                                )
                              })}
                            </span>
                          )
                        }
                        if (command.kind === 'number') {
                          const value = commandValues[key] ?? ''
                          const requestKey = `${device.id}:${command.key}:${JSON.stringify({ value: Number(value) })}`
                          return (
                            <span key={command.key} className="inline-flex items-center gap-1.5">
                              <input
                                aria-label={`${command.label} (${device.name})`}
                                type="number"
                                value={value}
                                onChange={(event) =>
                                  setCommandValues((current) => ({
                                    ...current,
                                    [key]: event.target.value
                                  }))
                                }
                                className="w-20 rounded-lg border border-border bg-raised px-2 py-2 text-xs text-text outline-none focus:border-accent"
                              />
                              <Button
                                disabled={
                                  busyCommand !== null ||
                                  value.trim() === '' ||
                                  !Number.isFinite(Number(value))
                                }
                                onClick={() =>
                                  void sendCommand(device, command.key, { value: Number(value) })
                                }
                              >
                                {busyCommand === requestKey ? 'Envoi…' : command.label}
                              </Button>
                            </span>
                          )
                        }
                        return (
                          <Button
                            key={command.key}
                            disabled={busyCommand !== null}
                            onClick={() => void sendCommand(device, command.key)}
                          >
                            {busyCommand === `${device.id}:${command.key}:{}`
                              ? 'Envoi…'
                              : command.label}
                          </Button>
                        )
                      })}
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          </Card>
        </div>
      ) : null}

      {photoDevices.length > 0 ? (
        <Card>
          <CardHeader title="Photos du cadre" description="Aperçois les photos de la carte SD, envoie une image ou supprime une photo depuis NEXUS." />
          <div className="space-y-5 px-5 py-4">
            {photoError ? <p role="alert" className="rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger">{photoError}</p> : null}
            {photoDevices.map((device) => (
              <section key={device.id} className="space-y-3 border-b border-border pb-4 last:border-0 last:pb-0">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium">{device.name}</p>
                    <p className="text-[11px] text-muted">{photosByDevice[device.id]?.length ?? '…'} photo(s) sur la carte SD</p>
                  </div>
                  <label className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-accent px-3.5 py-2 text-xs font-semibold text-[#07131a] hover:opacity-90">
                    {photoBusy === `${device.id}:upload` ? 'Envoi…' : 'Envoyer une photo'}
                    <input type="file" accept="image/*" className="sr-only" disabled={photoBusy !== null} onChange={(event) => { void uploadPhoto(device.id, event.currentTarget.files?.[0]); event.currentTarget.value = '' }} />
                  </label>
                </div>
                {photoPreview[device.id] ? <img src={photoPreview[device.id]} alt="Aperçu de la photo sélectionnée" className="max-h-80 max-w-full rounded-lg border border-border object-contain" /> : null}
                {(photosByDevice[device.id] ?? []).length === 0 ? <p className="text-xs text-muted">Aucune photo reçue ou serveur photo inaccessible.</p> : (
                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {(photosByDevice[device.id] ?? []).map((photo) => (
                      <div key={photo.name} className="flex min-w-0 items-center justify-between gap-2 rounded-lg border border-border bg-raised/40 px-3 py-2">
                        <button className="min-w-0 truncate text-left text-xs text-accent hover:underline" title={`Afficher ${photo.name}`} disabled={photoBusy !== null} onClick={() => void previewPhoto(device.id, photo.name)}>
                          {photoBusy === `${device.id}:preview:${photo.name}` ? 'Chargement…' : photo.name}
                        </button>
                        <span className="shrink-0 text-[10px] text-muted">{Math.max(1, Math.round(photo.size / 1024))} Ko</span>
                        <button aria-label={`Supprimer ${photo.name}`} title="Supprimer" className="rounded p-1 text-muted hover:bg-danger/10 hover:text-danger disabled:opacity-50" disabled={photoBusy !== null} onClick={() => void deletePhoto(device.id, photo.name)}><Trash2 size={14} /></button>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            ))}
          </div>
        </Card>
      ) : null}

      {type && projectDevices.length > 0 ? (
        <Card>
          <CardHeader
            title="Historique des mesures"
            description="Les relevés sont conservés dans la base locale et regroupés par intervalle pour alléger les graphiques."
            action={
              <select
                aria-label="Période de l’historique"
                value={historyRange}
                onChange={(event) => setHistoryRange(Number(event.target.value) as 6 | 24 | 168)}
                className="rounded-lg border border-border bg-bg px-2.5 py-1.5 text-xs text-primary outline-none focus:border-accent"
              >
                <option value={6}>6 heures</option>
                <option value={24}>24 heures</option>
                <option value={168}>7 jours</option>
              </select>
            }
          />
          <div className="space-y-5 px-5 py-4">
            {projectDevices.map((device) => {
              const values = telemetryValues(device)
              const keys = [
                ...deviceMetrics(device, type.metrics).map((metric) => metric.key),
                ...Object.keys(values).filter((key) => !deviceMetrics(device, type.metrics).some((metric) => metric.key === key))
              ]
              const points = history[device.id] ?? []
              return (
                <div key={device.id} className="space-y-3">
                  <p className="text-xs font-medium">{device.name}</p>
                  {keys.length === 0 ? (
                    <p className="text-xs text-muted">Aucune métrique connue pour cet appareil.</p>
                  ) : (
                    <div className="grid gap-3 lg:grid-cols-2">
                      {keys.map((key) => {
                        const definition = deviceMetrics(device, type.metrics).find((metric) => metric.key === key)
                        return (
                          <TelemetryChart
                            key={key}
                            points={points}
                            metricKey={key}
                            label={definition?.label ?? METRIC_LABELS[key] ?? key.replaceAll('_', ' ')}
                            unit={definition?.unit ?? METRIC_UNITS[key] ?? ''}
                            precision={definition?.precision ?? (key === 'temperature' || key === 'humidity' ? 1 : 0)}
                          />
                        )
                      })}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </Card>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-danger/30 bg-danger/5 px-5 py-4">
        <div>
          <p className="text-sm font-medium">Supprimer ce projet</p>
          <p className="mt-0.5 text-xs text-muted">
            Les appareils resteront enregistrés mais ne seront plus rattachés à un projet.
          </p>
        </div>
        <Button
          variant="ghost"
          className="text-danger hover:bg-danger/10 hover:text-danger"
          onClick={() => setDeletingProject(true)}
        >
          <Trash2 size={15} />
          Supprimer le projet
        </Button>
      </div>

      <p className="text-[11px] text-muted">
        Créé le {formatDateTime(project.createdAt)} · Dernière modification le{' '}
        {formatDateTime(project.updatedAt)}
      </p>

      <ProjectFormModal open={editOpen} project={project} onClose={() => setEditOpen(false)} />

      <DeviceFormModal
        open={deviceFormOpen}
        device={editingDevice}
        presetProjectId={project.id}
        onSaved={() => void loadProjects(true)}
        onClose={() => {
          setDeviceFormOpen(false)
          setEditingDevice(null)
        }}
      />

      <ConfirmDialog
        open={deletingDevice !== null}
        title="Retirer cet appareil ?"
        description={
          deletingDevice
            ? `L'appareil « ${deletingDevice.name} » sera définitivement supprimé de NEXUS.`
            : ''
        }
        onClose={() => setDeletingDevice(null)}
        onConfirm={async () => {
          if (deletingDevice) {
            await removeDevice(deletingDevice.id)
            await loadProjects(true)
          }
        }}
      />

      <ConfirmDialog
        open={deletingProject}
        title="Supprimer le projet ?"
        description={`Le projet « ${project.name} » sera supprimé. Ses appareils resteront enregistrés et deviendront non rattachés.`}
        onClose={() => setDeletingProject(false)}
        onConfirm={async () => {
          await removeProject(project.id)
          await loadDevices(true)
          navigate('/projects')
        }}
      />
    </div>
  )
}
