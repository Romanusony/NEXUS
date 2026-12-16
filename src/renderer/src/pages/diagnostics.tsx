import { useI18n } from '../hooks/use-i18n'
import {
  Activity,
  Cpu,
  Database,
  HardDrive,
  MemoryStick,
  Radar,
  RefreshCw,
  ShieldCheck,
  Timer,
  Wifi
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { DiscoveryState } from '@shared/types/ipc'
import { PageHeader } from '../components/page-header'
import { Badge, Button, Card, CardHeader, StatCard } from '../components/ui'
import { useDiagnostics } from '../hooks/use-diagnostics'
import { formatBytes, formatPercent, formatTime, formatUptime } from '../lib/format'

function processLabel(type: string): string {
  switch (type) {
    case 'Browser':
      return 'Interface'
    case 'Tab':
      return 'Onglet'
    case 'GPU':
      return 'GPU'
    case 'Utility':
      return 'Utilitaire'
    default:
      return type
  }
}

export function DiagnosticsPage(): React.JSX.Element {
  const { t } = useI18n()
  const navigate = useNavigate()
  const { data, error, loading, refresh } = useDiagnostics(3000)
  const [discovery, setDiscovery] = useState<DiscoveryState>({ candidates: [], error: null })
  const [mqttActionError, setMqttActionError] = useState<string | null>(null)
  useEffect(() => {
    let active = true
    void window.nexus.discovery.getCandidates().then((result) => {
      if (active && result.ok) setDiscovery(result.data)
    })
    const unsubscribe = window.nexus.discovery.onCandidates((state) => setDiscovery(state))
    return () => { active = false; unsubscribe() }
  }, [])

  const disconnectMqtt = async (): Promise<void> => {
    setMqttActionError(null)
    try {
      const result = await window.nexus.mqtt.disconnect()
      if (!result.ok) throw new Error(result.error.message)
      await refresh()
    } catch (cause) {
      setMqttActionError(cause instanceof Error ? cause.message : t('common.error'))
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('diagnostics.title')}
        description={t('diagnostics.subtitle')}
        action={
          <Button variant="subtle" onClick={() => void refresh()} disabled={loading}>
            <RefreshCw size={14} className={loading ? 'animate-spin' : undefined} />
            Actualiser
          </Button>
        }
      />

      {error ? (
        <div className="rounded-lg border border-danger/30 bg-danger/10 px-4 py-3 text-xs text-danger">
          {error}
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label={t('diagnostics.uptime')}
          value={data ? formatUptime(data.uptimeSeconds) : '—'}
          hint={t('diagnostics.mainProcess')}
          icon={Timer}
        />
        <StatCard
          label={t('diagnostics.cpu')}
          value={data ? formatPercent(data.cpuPercent) : '—'}
          hint={t('diagnostics.mainProcess')}
          icon={Cpu}
          tone="neutral"
        />
        <StatCard
          label={t('diagnostics.privateMemory')}
          value={data ? formatBytes(data.memory.privateBytes) : '—'}
          hint={data ? `${formatBytes(data.memory.workingSetBytes)} au total` : '—'}
          icon={MemoryStick}
          tone="success"
        />
        <StatCard
          label={t('diagnostics.db')}
          value={data ? formatBytes(data.databaseSizeBytes) : '—'}
          hint={t('diagnostics.dbFiles')}
          icon={Database}
          tone="accent"
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="p-4">
          <div className="flex items-center gap-2 text-sm font-medium"><Radar size={16} className="text-accent" />{t('diagnostics.mdns')}</div>
          <p className="mt-1 text-xs leading-relaxed text-muted">{t('diagnostics.mdnsDesc')} <code className="font-mono">_nexus._tcp</code>. Les appareils MQTT autorisés sont ajoutés à leur première publication.</p>
          <Badge tone={discovery.error ? 'warning' : 'success'}>{discovery.error ? 'Indisponible' : `${discovery.candidates.length} trouvé(s)`}</Badge>
        </Card>
        <Card className="p-4">
          <div className="flex items-center gap-2 text-sm font-medium"><Wifi size={16} className="text-accent" />{t('diagnostics.localNetwork')}</div>
          <p className="mt-1 text-xs leading-relaxed text-muted">{t('diagnostics.localNetworkDesc')}</p>
          <Badge tone="success">{t('diagnostics.localOnly')}</Badge>
        </Card>
        <Card className="p-4">
          <div className="flex items-center gap-2 text-sm font-medium"><ShieldCheck size={16} className="text-accent" />{t('diagnostics.mqttShared')}</div>
          <p className="mt-1 text-xs leading-relaxed text-muted">{t('diagnostics.mqttSharedDesc')}</p>
          <Button variant="subtle" className="mt-2" onClick={() => navigate('/settings')}>{t('diagnostics.openSettings')}</Button>
        </Card>
      </div>

      <Card>
        <CardHeader
          title={t('diagnostics.processesTitle')}
          description={t('diagnostics.processesDesc')}
          action={
            <Badge tone="accent">
              <Activity size={12} />
              {data ? formatTime(data.timestamp) : '—'}
            </Badge>
          }
        />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-xs">
            <thead className="text-[11px] tracking-wide text-muted uppercase">
              <tr className="border-b border-border">
                <th className="px-5 py-3 font-medium">{t("diagnostics.process")}</th>
                <th className="px-5 py-3 font-medium">PID</th>
                <th className="px-5 py-3 text-right font-medium">CPU</th>
                <th className="px-5 py-3 text-right font-medium">{t('diagnostics.privateMemory')}</th>
                <th className="px-5 py-3 text-right font-medium">{t('diagnostics.totalMemory')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {data?.processes.length ? (
                data.processes.map((process) => (
                  <tr key={`${process.pid}-${process.type}`}>
                    <td className="px-5 py-3 font-medium">{processLabel(process.type)}</td>
                    <td className="px-5 py-3 text-muted">{process.pid}</td>
                    <td className="px-5 py-3 text-right">{formatPercent(process.cpuPercent)}</td>
                    <td className="px-5 py-3 text-right">{formatBytes(process.privateBytes)}</td>
                    <td className="px-5 py-3 text-right text-muted">
                      {formatBytes(process.workingSetBytes)}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={5} className="px-5 py-8 text-center text-muted">
                    Chargement des mesures…
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title={t('diagnostics.storageTitle')} description={t('diagnostics.storageDesc')} />
          <div className="flex items-start gap-3 px-5 py-4">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-raised text-muted">
              <HardDrive size={17} strokeWidth={1.8} />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-medium">{t('diagnostics.database')}</p>
              <p className="mt-1 break-all font-mono text-[11px] leading-relaxed text-muted">
                {data?.databasePath ?? '—'}
              </p>
            </div>
          </div>
        </Card>

        <Card>
          <CardHeader
            title={t('diagnostics.brokerTitle')}
            description={t('diagnostics.brokerDesc')}
          />
          <div className="space-y-4 px-5 py-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                tone={
                  data?.mqttStatus === 'connected'
                    ? 'success'
                    : data?.mqttStatus === 'error'
                      ? 'danger'
                      : 'neutral'
                }
              >
                {data?.mqttStatus === 'connected'
                  ? t('diagnostics.connected')
              : data?.mqttStatus === 'connecting'
                    ? t('diagnostics.connecting')
                    : data?.mqttStatus === 'reconnecting'
                      ? t('diagnostics.reconnecting')
                      : data?.mqttStatus === 'error'
                        ? t('status.error')
                        : data?.mqttStatus === 'not-configured'
                          ? t('diagnostics.notConfigured')
                          : t('diagnostics.disconnected')}
              </Badge>
              <Badge tone={data?.mqtt.brokerInstalled ? 'success' : 'warning'}>
                {data?.mqtt.brokerInstalled ? t('diagnostics.mosquittoDetected') : t('diagnostics.mosquittoMissing')}
              </Badge>
              <Badge tone={data?.mqtt.brokerManaged ? 'accent' : 'neutral'}>
                {data?.mqtt.brokerManaged ? t('diagnostics.managedByNexus') : t('diagnostics.externalOrStopped')}
              </Badge>
              <span className="text-xs text-muted">
                {data?.mqtt.receivedMessages ?? 0} messages · {data?.mqtt.rejectedMessages ?? 0}{' '}
                {t('diagnostics.rejected')}
              </span>
            </div>

            {data?.mqtt.lastError ? (
              <p className="text-xs text-danger">{data.mqtt.lastError}</p>
            ) : null}
            {mqttActionError ? <p className="text-xs text-danger">{mqttActionError}</p> : null}
            <p className="text-xs leading-relaxed text-muted">
              La configuration du broker et le compte MQTT des appareils se gèrent dans{' '}
              <span className="text-text">{t('nav.settings')}</span>. Cette page affiche le diagnostic réseau.
            </p>
            <div className="flex flex-wrap gap-2">
              {data?.mqttStatus === 'connected' || data?.mqttStatus === 'connecting' || data?.mqttStatus === 'reconnecting' ? (
                <Button onClick={() => void disconnectMqtt()}>{t('diagnostics.disconnect')}</Button>
              ) : null}
            </div>

            <div className="border-t border-border pt-3">
              <p className="text-xs font-medium">{t("diagnostics.activeSubscriptions")}</p>
              {data?.mqtt.subscriptions.length ? (
                <ul className="mt-2 grid gap-1 font-mono text-[11px] text-muted sm:grid-cols-2">
                  {data.mqtt.subscriptions.map((topic) => (
                    <li key={topic}>{topic}</li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1 text-xs text-muted">
                  Ils apparaîtront après la connexion au broker.
                </p>
              )}
              {data?.mqtt.lastMessageAt ? (
                <p className="mt-2 text-[11px] text-muted">
                  Dernier message : {formatTime(data.mqtt.lastMessageAt)}
                </p>
              ) : null}
            </div>
          </div>
        </Card>
      </div>

    </div>
  )
}
