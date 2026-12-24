import { useEffect, useMemo, useState } from 'react'
import { Cpu, Lightbulb, Plus, RadioTower, Search } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useLocal } from '../lib/studio'
import { identifyUSB } from '@shared/studio'
import { useLinks, statusLabel, request } from '../hooks/use-links'
import type { DeviceRecord } from '@shared/types/project'
import type { DiscoveryCandidate } from '@shared/types/ipc'
import { PageHeader } from '../components/page-header'
import { ConfirmDialog } from '../components/confirm-dialog'
import { DeviceFormModal } from '../components/device-form-modal'
import { DeviceList } from '../components/device-list'
import { WledDeviceList } from '../components/wled-device-list'
import { Modal } from '../components/modal'
import UsbPage, { UsbMonitor } from './usb'
import GoveePage from './govee'
import { Badge, Button, Card, CardHeader, EmptyState } from '../components/ui'
import { useDeviceStore } from '../store/device-store'
import { useProjectStore } from '../store/project-store'
import { useSettingsStore } from '../store/settings-store'
import { useI18n } from '../hooks/use-i18n'

export function DevicesPage(): React.JSX.Element {
  const { t } = useI18n()
  const navigate = useNavigate()
  const [names] = useLocal<Record<string, string>>('names', {})
  const [icons] = useLocal<Record<string, string>>('deviceIcons', {})
  const allLinks = useLinks()
  const [ports, setPorts] = useState<string[]>([])
  const [bleNotice, setBleNotice] = useState('')
  const links = allLinks.filter((link) => link.transport === 'usb' || link.saved)
  const [addMode, setAddMode] = useState<'usb' | 'ble' | 'wifi' | 'mqtt' | null>(null)
  const [addOpen, setAddOpen] = useState(false)
  const devices = useDeviceStore((state) => state.devices)
  const loading = useDeviceStore((state) => state.loading)
  const error = useDeviceStore((state) => state.error)
  const loadDevices = useDeviceStore((state) => state.load)
  const applyMqttUpdate = useDeviceStore((state) => state.applyMqttUpdate)
  const removeDevice = useDeviceStore((state) => state.remove)
  const createDevice = useDeviceStore((state) => state.create)

  const projects = useProjectStore((state) => state.projects)
  const loadProjects = useProjectStore((state) => state.load)
  const saved = useSettingsStore((state) => state.settings!.wledStrips)
  const [found, setFound] = useState<Array<{ host: string; name: string }>>([])
  useEffect(() => {
    let active = true
    const discover = async () => {
      const result = await window.nexus.wled.discover(true)
      if (active && result.ok) setFound(result.data)
    }
    const start = setTimeout(discover, 0)
    const timer = setInterval(discover, 60000)
    return () => {
      active = false
      clearTimeout(start)
      clearInterval(timer)
    }
  }, [])
  const wledStrips = useMemo(
    () => [
      ...saved,
      ...found
        .filter((d) => !saved.some((s) => s.host === d.host))
        .map(({ host, name }) => ({
          host,
          name,
          id: 'mdns-' + host,
          groupId: null,
          projectId: null,
          favorites: [],
          presets: []
        }))
    ],
    [saved, found]
  )

  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<DeviceRecord | null>(null)
  const [deleting, setDeleting] = useState<DeviceRecord | null>(null)
  const [search, setSearch] = useState('')
  const [projectFilter, setProjectFilter] = useState('all')
  const [discovery, setDiscovery] = useState<{
    candidates: DiscoveryCandidate[]
    error: string | null
  }>({ candidates: [], error: null })
  const [pairingProject, setPairingProject] = useState('')
  const [pairingId, setPairingId] = useState<string | null>(null)
  const [pairingError, setPairingError] = useState<string | null>(null)

  useEffect(() => {
    void loadDevices()
    void loadProjects()
  }, [loadDevices, loadProjects])

  useEffect(() => window.nexus.mqtt.onDeviceUpdate(applyMqttUpdate), [applyMqttUpdate])

  useEffect(() => {
    let active = true
    void window.nexus.discovery.getCandidates().then((result) => {
      if (active && result.ok) setDiscovery(result.data)
    })
    const unsubscribe = window.nexus.discovery.onCandidates(setDiscovery)
    return () => {
      active = false
      unsubscribe()
    }
  }, [])

  const pairCandidate = async (candidate: DiscoveryCandidate): Promise<void> => {
    setPairingId(candidate.mqttClientId)
    setPairingError(null)
    try {
      await createDevice({
        name: candidate.name,
        projectId: pairingProject || null,
        transport: 'mqtt',
        mqttClientId: candidate.mqttClientId,
        serialPort: '',
        serialBaud: 115200,
        ip: candidate.ip ?? '',
        mac: '',
        model: candidate.model ?? '',
        firmware: candidate.firmware ?? ''
      })
      setDiscovery((current) => ({
        ...current,
        candidates: current.candidates.filter(
          (item) => item.mqttClientId !== candidate.mqttClientId
        )
      }))
    } catch (cause) {
      setPairingError(cause instanceof Error ? cause.message : t('devices.addError'))
    } finally {
      setPairingId(null)
    }
  }

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase()
    return devices.filter((device) => {
      if (projectFilter === 'none' && device.projectId !== null) {
        return false
      }
      if (
        projectFilter !== 'all' &&
        projectFilter !== 'none' &&
        device.projectId !== projectFilter
      ) {
        return false
      }
      if (query.length === 0) {
        return true
      }
      return `${device.name} ${device.mqttClientId} ${device.ip ?? ''} ${device.model ?? ''} ${device.mac ?? ''}`
        .toLowerCase()
        .includes(query)
    })
  }, [devices, projectFilter, search])

  const mqttDevices = useMemo(
    () => filtered.filter((device) => device.transport === 'mqtt'),
    [filtered]
  )
  const serialDevices = useMemo(
    () => filtered.filter((device) => device.transport !== 'mqtt'),
    [filtered]
  )
  const filteredStrips = useMemo(() => {
    const query = search.trim().toLowerCase()
    return wledStrips.filter((strip) => {
      if (
        projectFilter !== 'all' &&
        projectFilter !== 'none' &&
        strip.projectId !== projectFilter
      ) {
        return false
      }
      if (projectFilter === 'none' && strip.projectId !== null) return false
      return query.length === 0 || `${strip.name} ${strip.host}`.toLowerCase().includes(query)
    })
  }, [wledStrips, projectFilter, search])

  const filteredLinks =
    projectFilter === 'all' || projectFilter === 'none'
      ? links.filter((link) =>
          ((names[link.id] || '') + ' ' + link.model + ' ' + link.id)
            .toLowerCase()
            .includes(search.trim().toLowerCase())
        )
      : []
  const totalRegistered = devices.length + wledStrips.length + links.length
  const totalShown =
    mqttDevices.length + serialDevices.length + filteredStrips.length + filteredLinks.length

  const openCreate = (): void => {
    setEditing(null)
    setAddMode(null)
    setAddOpen(true)
    setBleNotice('Recherche Bluetooth…')
    void request({ op: 'scan' })
      .then(() => setBleNotice('Recherche terminée'))
      .catch(() => setBleNotice('Bluetooth indisponible'))
    void window.nexus.devices.serialPorts().then((r) => {
      if (r.ok) setPorts(r.data.map((p) => p.path + ' · ' + identifyUSB(p)))
    })
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('devices.title')}
        description={t('devices.subtitle')}
        action={
          <Button variant="primary" onClick={openCreate}>
            <Plus size={15} />
            {t('devices.add')}
          </Button>
        }
      />

      {error ? (
        <div className="rounded-lg border border-danger/30 bg-danger/10 px-4 py-3 text-xs text-danger">
          {error}
        </div>
      ) : null}

      <Modal open={addOpen} onClose={() => setAddOpen(false)} title={t('devices.add')} size="lg">
        <div className="space-y-4">
          <div className="rounded-xl bg-raised p-4 text-xs leading-6">
            <strong>Détection locale</strong> · {bleNotice}
            <p>
              {ports.join(' / ') || 'Aucun port COM'} ·{' '}
              {allLinks.filter((l) => l.transport === 'ble').length} Govee · {found.length} WLED ·{' '}
              {discovery.candidates.length} annonce(s) MQTT
            </p>
            <p>
              Choisissez une liaison pour configurer l’appareil. Aucun projet n’est créé
              automatiquement.
            </p>
          </div>
          <div className="flex flex-wrap gap-2" aria-label="Mode de connexion">
            {(
              [
                ['usb', 'USB'],
                ['ble', 'Bluetooth'],
                ['wifi', 'Wi-Fi'],
                ['mqtt', 'MQTT']
              ] as const
            ).map(([id, label]) => (
              <Button
                key={id}
                variant={addMode === id ? 'primary' : 'subtle'}
                aria-pressed={addMode === id}
                onClick={() => setAddMode(id)}
              >
                {label}
              </Button>
            ))}
            <Button
              onClick={() => {
                setAddOpen(false)
                setFormOpen(true)
              }}
            >
              Configuration manuelle
            </Button>
          </div>
          {addMode === 'usb' && <UsbPage embedded />}
          {addMode === 'ble' && <GoveePage embedded />}
          {addMode === 'wifi' && (
            <>
              <Button
                onClick={() => {
                  void window.nexus.wled.discover(true).then((result) => {
                    if (result.ok) setFound(result.data)
                  })
                }}
              >
                Rechercher des bandeaux WLED
              </Button>
              <WledDeviceList
                strips={wledStrips}
                onOpen={(strip) => {
                  setAddOpen(false)
                  navigate(
                    strip.id.startsWith('mdns-')
                      ? '/wled?' + new URLSearchParams({ host: strip.host, name: strip.name })
                      : '/wled?strip=' + encodeURIComponent(strip.id)
                  )
                }}
              />
              <Button onClick={() => navigate('/wled')}>Configurer un bandeau WLED</Button>
            </>
          )}
          {addMode === 'mqtt' && discovery.candidates.length === 0 && (
            <p className="text-sm text-muted">
              Aucun appareil MQTT annoncé. Vous pouvez saisir ses informations manuellement.
            </p>
          )}
          {addMode === 'mqtt' && discovery.candidates.length > 0 ? (
            <Card>
              <CardHeader
                title={`MQTT · ${t('devices.discovered')}`}
                description={t('devices.discoveredDesc')}
              />
              <div className="space-y-3 px-5 py-4">
                <label className="flex max-w-sm flex-col gap-1 text-xs text-muted">
                  {t('devices.projectToLink')}
                  <select
                    value={pairingProject}
                    onChange={(event) => setPairingProject(event.target.value)}
                    className="rounded-lg border border-border bg-bg px-2.5 py-2 text-xs text-primary"
                  >
                    <option value="">{t('devices.noProject')}</option>
                    {projects.map((project) => (
                      <option key={project.id} value={project.id}>
                        {project.name}
                      </option>
                    ))}
                  </select>
                </label>
                {pairingError ? <p className="text-xs text-danger">{pairingError}</p> : null}
                {discovery.candidates.map((candidate) => (
                  <div
                    key={candidate.mqttClientId}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-raised/50 px-3 py-2.5"
                  >
                    <div>
                      <p className="text-xs font-medium">{candidate.name}</p>
                      <p className="mt-0.5 font-mono text-[11px] text-muted">
                        {candidate.mqttClientId} · {candidate.ip ?? 'IP indisponible'} ·{' '}
                        {candidate.model ?? candidate.type}
                      </p>
                    </div>
                    <Button
                      disabled={
                        pairingId !== null ||
                        devices.some((device) => device.mqttClientId === candidate.mqttClientId)
                      }
                      onClick={() => void pairCandidate(candidate)}
                    >
                      {pairingId === candidate.mqttClientId
                        ? t('devices.adding')
                        : devices.some((device) => device.mqttClientId === candidate.mqttClientId)
                          ? t('devices.alreadyAdded')
                          : t('devices.associate')}
                    </Button>
                  </div>
                ))}
              </div>
            </Card>
          ) : null}
        </div>
      </Modal>

      <Card>
        <CardHeader
          title={t('devices.registered').replace('{count}', String(totalRegistered))}
          description="Appareils USB, Bluetooth et réseau."
          action={
            totalRegistered > 0 ? (
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search
                    size={14}
                    className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-muted"
                  />
                  <input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder={t('devices.search')}
                    aria-label={t('devices.searchLabel')}
                    className="w-48 rounded-lg border border-border bg-bg py-1.5 pr-2.5 pl-8 text-xs outline-none transition-colors placeholder:text-muted/70 focus:border-accent"
                  />
                </div>
                <select
                  value={projectFilter}
                  onChange={(event) => setProjectFilter(event.target.value)}
                  aria-label={t('devices.projectToLink')}
                  className="rounded-lg border border-border bg-bg px-2.5 py-1.5 text-xs outline-none transition-colors focus:border-accent"
                >
                  <option value="all">{t('devices.allProjects')}</option>
                  <option value="none">{t('devices.withoutProject')}</option>
                  {projects.map((project) => (
                    <option key={project.id} value={project.id}>
                      {project.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : null
          }
        />

        {loading && totalRegistered === 0 ? (
          <p className="px-5 py-6 text-xs text-muted">{t('devices.loading')}</p>
        ) : totalRegistered === 0 ? (
          <EmptyState
            icon={Cpu}
            title={t('devices.emptyTitle')}
            description={t('devices.emptyDesc')}
          />
        ) : totalShown === 0 ? (
          <EmptyState
            icon={Search}
            title={t('devices.noMatchTitle')}
            description={t('devices.noMatchDesc')}
            action={
              <Button
                variant="subtle"
                onClick={() => {
                  setSearch('')
                  setProjectFilter('all')
                }}
              >
                {t('devices.resetFilters')}
              </Button>
            }
          />
        ) : (
          <div className="divide-y divide-border">
            {filteredLinks.map((link) => (
              <details key={link.id} className="px-5 py-3">
                <summary className="cursor-pointer text-sm">
                  <strong>
                    {icons[link.id]} {names[link.id] || link.model}
                  </strong>{' '}
                  · {link.id} · {link.transport === 'ble' ? 'Bluetooth' : 'USB'} ·{' '}
                  {statusLabel[link.status]}
                </summary>
                <div className="mt-3">
                  {link.transport === 'usb' ? (
                    <>
                      <UsbMonitor link={link} />
                      {link.keys && (
                        <Button onClick={() => navigate('/usb')}>Configurer le macropad</Button>
                      )}
                    </>
                  ) : (
                    <Button onClick={() => navigate('/govee')}>Contrôler le bandeau</Button>
                  )}
                </div>
              </details>
            ))}
            <section aria-label="Appareils MQTT">
              <div className="flex flex-wrap items-center gap-2 bg-raised/30 px-5 py-3">
                <RadioTower size={15} className="text-accent" />
                <h2 className="text-xs font-semibold uppercase tracking-wide">Appareils MQTT</h2>
                <Badge tone="neutral">{mqttDevices.length}</Badge>
                <span className="text-[11px] text-muted">
                  Broker MQTT · client_id / IP / télémétrie
                </span>
              </div>
              {mqttDevices.length > 0 ? (
                <DeviceList
                  devices={mqttDevices}
                  showProject
                  onOpen={(device) => navigate(`/devices/${device.id}`)}
                  onEdit={(device) => {
                    setEditing(device)
                    setFormOpen(true)
                  }}
                  onDelete={(device) => setDeleting(device)}
                />
              ) : (
                <p className="px-5 py-4 text-xs text-muted">Aucun appareil MQTT correspondant.</p>
              )}
            </section>

            <section aria-label="Appareils WLED">
              <div className="flex flex-wrap items-center gap-2 bg-raised/30 px-5 py-3">
                <Lightbulb size={15} className="text-accent" />
                <h2 className="text-xs font-semibold uppercase tracking-wide">Appareils WLED</h2>
                <Badge tone="neutral">{filteredStrips.length}</Badge>
                <span className="text-[11px] text-muted">
                  HTTP local · état en direct / favoris / préréglages
                </span>
              </div>
              <WledDeviceList
                strips={filteredStrips}
                onOpen={(strip) =>
                  navigate(
                    strip.id.startsWith('mdns-')
                      ? '/wled?' + new URLSearchParams({ host: strip.host, name: strip.name })
                      : `/wled?strip=${encodeURIComponent(strip.id)}`
                  )
                }
              />
            </section>

            {serialDevices.length > 0 ? (
              <section aria-label="Appareils série">
                <div className="flex flex-wrap items-center gap-2 bg-raised/30 px-5 py-3">
                  <Cpu size={15} className="text-accent" />
                  <h2 className="text-xs font-semibold uppercase tracking-wide">Appareils série</h2>
                  <Badge tone="neutral">{serialDevices.length}</Badge>
                </div>
                <DeviceList
                  devices={serialDevices}
                  showProject
                  onOpen={(device) => navigate(`/devices/${device.id}`)}
                  onEdit={(device) => {
                    setEditing(device)
                    setFormOpen(true)
                  }}
                  onDelete={(device) => setDeleting(device)}
                />
              </section>
            ) : null}
          </div>
        )}
      </Card>

      <DeviceFormModal
        open={formOpen}
        device={editing}
        onSaved={() => void loadProjects(true)}
        onClose={() => {
          setFormOpen(false)
          setEditing(null)
        }}
      />

      <ConfirmDialog
        open={deleting !== null}
        title={t('devices.deleteTitle')}
        description={
          deleting
            ? t('devices.deleteDesc')
                .replace('{name}', deleting.name)
                .replace('{id}', deleting.mqttClientId)
            : ''
        }
        onClose={() => setDeleting(null)}
        onConfirm={async () => {
          if (deleting) {
            await removeDevice(deleting.id)
            await loadProjects(true)
          }
        }}
      />
    </div>
  )
}
