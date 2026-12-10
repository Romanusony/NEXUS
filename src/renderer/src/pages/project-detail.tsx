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
import type { MqttDeviceConfig, TelemetryPoint } from '@shared/types/ipc'
import { PageHeader } from '../components/page-header'
import { ConfirmDialog } from '../components/confirm-dialog'
import { DeviceFormModal } from '../components/device-form-modal'
import { DeviceList } from '../components/device-list'
import { DevicePhotoManager } from '../components/device-photo-manager'
import { ProjectFormModal } from '../components/project-form-modal'
import { Badge, Button, Card, CardHeader, EmptyState } from '../components/ui'
import { PROJECT_ICONS } from '../lib/project-icons'
import { formatDateTime, formatRelativeTime } from '../lib/format'
import { METRIC_LABELS, METRIC_UNITS, telemetryValues } from '../lib/telemetry'
import { useDeviceStore } from '../store/device-store'
import { useProjectStore } from '../store/project-store'
import { useSettingsStore } from '../store/settings-store'
import { TelemetryChart } from '../components/telemetry-chart'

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
  const settings = useSettingsStore((state) => state.settings)
  const updateSettings = useSettingsStore((state) => state.update)

  const [editOpen, setEditOpen] = useState(false)
  const [deviceFormOpen, setDeviceFormOpen] = useState(false)
  const [editingDevice, setEditingDevice] = useState<DeviceRecord | null>(null)
  const [deletingDevice, setDeletingDevice] = useState<DeviceRecord | null>(null)
  const [deletingProject, setDeletingProject] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [commandValues, setCommandValues] = useState<Record<string, string>>({})
  const [busyCommand, setBusyCommand] = useState<string | null>(null)
  const [deviceConfigs, setDeviceConfigs] = useState<Record<string, MqttDeviceConfig>>({})
  const [configDrafts, setConfigDrafts] = useState<Record<string, string>>({})
  const [savingConfig, setSavingConfig] = useState<string | null>(null)
  const [configError, setConfigError] = useState<string | null>(null)
  const [history, setHistory] = useState<Record<string, TelemetryPoint[]>>({})
  const [historyRange, setHistoryRange] = useState<6 | 24 | 168>(24)

  useEffect(() => {
    void loadProjects()
    void loadDevices()
  }, [loadProjects, loadDevices])

  const project = projects.find((item) => item.id === id) ?? null
  const projectDevices = devices.filter((device) => device.projectId === id)
  const photoDevices = projectDevices.filter((device) => deviceCapabilities(device)?.widgets?.includes('photo-frame'))
  const type = types.find((item) => item.id === project?.typeId) ?? null
  const hasWeatherTelemetry = projectDevices.some((device) => {
    const metrics = telemetryValues(device)
    return 'temperature' in metrics && 'humidity' in metrics
  })
  const wledStrips = settings?.wledStrips ?? []
  const projectWledStrips = wledStrips.filter((strip) => strip.projectId === id)
  const availableWledStrips = wledStrips.filter((strip) => !strip.projectId || strip.projectId === id)

  const assignWledToProject = async (stripId: string, projectIdValue: string | null): Promise<void> => {
    const current = useSettingsStore.getState().settings?.wledStrips ?? []
    try {
      await updateSettings({
        wledStrips: current.map((strip) => strip.id === stripId ? { ...strip, projectId: projectIdValue } : strip)
      })
      setNotice(projectIdValue ? 'Bandeau ajoute au projet.' : 'Bandeau retire du projet.')
    } catch (cause) {
      setNotice(cause instanceof Error ? cause.message : 'Impossible de mettre a jour le bandeau WLED.')
    }
  }
  const effectiveSettings =
    type?.settings && type.settings.length > 0
      ? type.settings
      : type?.id === 'weather-station' || hasWeatherTelemetry
        ? [
            { key: 'report_interval_seconds', label: 'Intervalle des mesures', kind: 'number' as const, unit: 's', min: 1, max: 3600, step: 1, default: 30 },
            { key: 'temperature_offset_c', label: 'Correction temp?rature', kind: 'number' as const, unit: '?C', min: -50, max: 50, step: 0.1, default: 0 },
            { key: 'humidity_offset_pct', label: 'Correction humidit?', kind: 'number' as const, unit: '%', min: -100, max: 100, step: 0.1, default: 0 }
          ]
        : []
  const showSettings = effectiveSettings.length > 0
  const projectDeviceIds = projectDevices.map((device) => device.id).join(',')

  useEffect(() => {
    const deviceIds = projectDeviceIds ? projectDeviceIds.split(',') : []
    const defaults = Object.fromEntries(
      (type?.settings && type.settings.length > 0
        ? type.settings
        : type?.id === 'weather-station'
          ? [
              { key: 'report_interval_seconds', default: 30 },
              { key: 'temperature_offset_c', default: 0 },
              { key: 'humidity_offset_pct', default: 0 }
            ]
          : []
      )
        .filter((setting) => (setting as { default?: unknown }).default !== undefined)
        .map((setting) => [setting.key, (setting as { default?: unknown }).default as string | number | boolean])
    )
    const refresh = (deviceId: string): void => {
      void window.nexus.mqtt.getDeviceConfig(deviceId).then((result) => {
        if (!result.ok) return
        setDeviceConfigs((current) => ({ ...current, [deviceId]: result.data }))
        setConfigDrafts((current) =>
          deviceId in current &&
          !(Object.keys(defaults).length > 0 && result.data.revision === 0 && current[deviceId]?.trim() === '{}')
            ? current
            : {
                ...current,
                [deviceId]: JSON.stringify(
                  Object.keys(result.data.settings).length > 0
                    ? result.data.settings
                    : Object.keys(defaults).length > 0
                      ? defaults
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
  }, [projectDeviceIds, historyRange, type?.id, type?.settings, applyMqttUpdate])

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
          title="Bandeaux WLED du projet"
          description="Associe des bandeaux WLED a ce projet pour les retrouver ici. La gestion complete reste dans la page WLED."
          action={<Link to="/wled" className="text-xs text-accent hover:underline">Ouvrir WLED</Link>}
        />
        {projectWledStrips.length === 0 ? (
          <p className="px-5 py-4 text-xs text-muted">Aucun bandeau WLED dans ce projet.</p>
        ) : (
          <div className="divide-y divide-border">
            {projectWledStrips.map((strip) => (
              <div key={strip.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                <div>
                  <p className="text-sm font-medium text-text">{strip.name}</p>
                  <p className="text-xs text-muted">{strip.host}</p>
                </div>
                <Button variant="subtle" onClick={() => void assignWledToProject(strip.id, null)}>Retirer du projet</Button>
              </div>
            ))}
          </div>
        )}
        <div className="border-t border-border px-5 py-4">
          <label className="block text-xs text-muted">Ajouter un bandeau existant
            <div className="mt-2 flex flex-wrap gap-2">
              <select id="add-wled-project" defaultValue="" className="min-w-[220px] rounded border border-border bg-raised px-2 py-1.5 text-sm text-text">
                <option value="">Selectionner un bandeau...</option>
                {availableWledStrips.filter((s) => s.projectId !== id).map((strip) => (
                  <option key={strip.id} value={strip.id}>{strip.name} ({strip.host})</option>
                ))}
              </select>
              <Button variant="subtle" onClick={() => {
                const el = document.getElementById('add-wled-project') as HTMLSelectElement | null
                const value = el?.value
                if (value) { void assignWledToProject(value, id); if (el) el.value = '' }
              }}>Ajouter au projet</Button>
            </div>
          </label>
          {availableWledStrips.filter((s) => s.projectId !== id).length === 0 ? (
            <p className="mt-2 text-[11px] text-muted">Aucun autre bandeau disponible. Ajoute-en depuis la page WLED.</p>
          ) : null}
        </div>
      </Card>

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
            onOpen={(device) => navigate(`/devices/${device.id}`)}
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
            title="Identifiants MQTT des appareils"
            description="Un compte MQTT partagé pour tous les ESP32 ; chaque appareil reste identifié par son propre clientId."
          />
          <div className="space-y-3 px-5 py-4">
            <p className="text-xs leading-relaxed text-muted">
              Recopie le compte partagé affiché dans <strong>Paramètres → MQTT (broker et appareils)</strong>,
              puis utilise l’identifiant MQTT ci-dessous comme clientId dans le firmware. NEXUS
              reconnaît l’appareil automatiquement dès sa première publication.
            </p>
            <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border">
              {projectDevices.map((device) => (
                <li
                  key={device.id}
                  className="flex flex-wrap items-center justify-between gap-2 bg-raised/30 px-3 py-2.5"
                >
                  <span className="text-xs font-medium">{device.name}</span>
                  <code className="select-all font-mono text-[11px] text-accent">
                    {device.mqttClientId}
                  </code>
                </li>
              ))}
            </ul>
          </div>
        </Card>
      ) : null}

      {projectDevices.length > 0 ? (
        <Card>
          <CardHeader
            title={showSettings ? (type?.id === 'weather-station' ? 'R?glages de la station m?t?o' : "R?glages de l'appareil") : 'Configuration des appareils'}
            description={showSettings
              ? 'R?glez les param?tres d?clar?s par le type de projet, puis publiez la configuration.'
              : "Publiez une configuration versionn?e ; l'ESP32 confirme la r?vision r?ellement appliqu?e sur nexus/v1/<id>/config/state."}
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
                  {showSettings ? (
                    <div className="grid gap-3 sm:grid-cols-3">
                      {effectiveSettings.map((setting) => {
                        const configSettings = parseConfigDraft(configDrafts[device.id] ?? '{}')
                        const fallback = (setting as { default?: unknown }).default
                        const value = configSettings[setting.key]
                        if (setting.kind === 'boolean') {
                          const checked = typeof value === 'boolean' ? value : Boolean(fallback)
                          return (
                            <label key={setting.key} className="flex items-center gap-2 text-[11px] text-muted">
                              <input
                                type="checkbox"
                                aria-label={`${setting.label} pour ${device.name}`}
                                checked={checked}
                                onChange={(event) => {
                                  const next = { ...parseConfigDraft(configDrafts[device.id] ?? '{}'), [setting.key]: event.target.checked }
                                  setConfigDrafts((current) => ({ ...current, [device.id]: JSON.stringify(next, null, 2) }))
                                }}
                              />
                              {setting.label}
                            </label>
                          )
                        }
                        if (setting.kind === 'string') {
                          const text = typeof value === 'string' ? value : typeof fallback === 'string' ? fallback : ''
                          return (
                            <label key={setting.key} className="flex flex-col gap-1 text-[11px] text-muted">
                              {setting.label}
                              <input
                                aria-label={`${setting.label} pour ${device.name}`}
                                type="text"
                                value={text}
                                onChange={(event) => {
                                  const next = { ...parseConfigDraft(configDrafts[device.id] ?? '{}'), [setting.key]: event.target.value }
                                  setConfigDrafts((current) => ({ ...current, [device.id]: JSON.stringify(next, null, 2) }))
                                }}
                                className="rounded-md border border-border bg-base px-2.5 py-2 text-xs text-primary outline-none focus:border-accent"
                              />
                            </label>
                          )
                        }
                        const num = typeof value === 'number' ? value : typeof fallback === 'number' ? fallback : 0
                        return (
                          <label key={setting.key} className="flex flex-col gap-1 text-[11px] text-muted">
                            {setting.label}{(setting as { unit?: string }).unit ? ` (${(setting as { unit?: string }).unit})` : ''}
                            <input
                              aria-label={`${setting.label} pour ${device.name}`}
                              type="number"
                              min={(setting as { min?: number }).min}
                              max={(setting as { max?: number }).max}
                              step={(setting as { step?: number }).step ?? 1}
                              value={num}
                              onChange={(event) => {
                                const raw = event.target.value
                                if (raw === '' || raw === '-' || raw === '.' || raw === '-.') return
                                const parsed = Number(raw)
                                if (!Number.isFinite(parsed)) return
                                const next = { ...parseConfigDraft(configDrafts[device.id] ?? '{}'), [setting.key]: parsed }
                                setConfigDrafts((current) => ({ ...current, [device.id]: JSON.stringify(next, null, 2) }))
                              }}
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
          <CardHeader title="Photos des cadres" description="Aperçois, télécharge, envoie ou supprime les photos de la carte SD depuis NEXUS." />
          <div className="space-y-5 px-5 py-4">
            {photoDevices.map((device) => (
              <DevicePhotoManager key={device.id} device={device} />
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
