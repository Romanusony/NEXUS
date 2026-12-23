import { useCallback, useEffect, useState } from 'react'
import { RadioTower, RefreshCw } from 'lucide-react'
import type { MqttConnectionSettings, MqttDiagnostics } from '@shared/types/ipc'
import { Badge, Button, Card, CardHeader } from './ui'
import { formatDateTime, formatRelativeTime } from '../lib/format'

interface BrokerInfo {
  settings: MqttConnectionSettings | null
  diagnostics: MqttDiagnostics | null
  error: string | null
}

const STATUS_LABELS: Record<string, string> = {
  'not-configured': 'Non configuré',
  disconnected: 'Déconnecté',
  connecting: 'Connexion…',
  connected: 'Connecté',
  reconnecting: 'Reconnexion…',
  error: 'Erreur'
}

function brokerAddress(url: string | null | undefined): {
  host: string
  port: string
  protocol: string
} {
  if (!url) return { host: '—', port: '—', protocol: '—' }
  try {
    const parsed = new URL(url)
    return {
      host: parsed.hostname || '—',
      port:
        parsed.port ||
        (parsed.protocol === 'mqtts:' || parsed.protocol === 'wss:' ? '8883' : '1883'),
      protocol: parsed.protocol.replace(':', '').toUpperCase()
    }
  } catch {
    return { host: '—', port: '—', protocol: '—' }
  }
}

/** Informations réelles du broker MQTT actif, sans jamais exposer le mot de passe. */
export function MqttBrokerInfo(): React.JSX.Element {
  const [info, setInfo] = useState<BrokerInfo>({ settings: null, diagnostics: null, error: null })
  const [loading, setLoading] = useState(false)

  const refresh = useCallback(async (): Promise<void> => {
    setLoading(true)
    try {
      const [settingsResult, diagnosticsResult] = await Promise.all([
        window.nexus.mqtt.getSettings(),
        window.nexus.mqtt.getStatus()
      ])
      setInfo({
        settings: settingsResult.ok ? settingsResult.data : null,
        diagnostics: diagnosticsResult.ok ? diagnosticsResult.data : null,
        error: !settingsResult.ok
          ? settingsResult.error.message
          : !diagnosticsResult.ok
            ? diagnosticsResult.error.message
            : null
      })
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    const initial = setTimeout(() => void refresh(), 0)
    const timer = setInterval(() => void refresh(), 5000)
    return () => {
      clearTimeout(initial)
      clearInterval(timer)
    }
  }, [refresh])

  const { settings, diagnostics, error } = info
  const activeUrl = diagnostics?.brokerUrl ?? (settings?.configured ? settings.brokerUrl : null)
  const address = brokerAddress(activeUrl)
  const status = diagnostics?.status ?? 'not-configured'
  const tone = status === 'connected' ? 'success' : status === 'error' ? 'danger' : 'neutral'

  return (
    <Card>
      <CardHeader
        title="Broker MQTT actif"
        description="Informations issues de la configuration et de l’état de connexion réels."
        action={
          <div className="flex items-center gap-2">
            <Badge tone={tone}>{STATUS_LABELS[status] ?? status}</Badge>
            <Button variant="subtle" onClick={() => void refresh()} disabled={loading}>
              <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
              Actualiser
            </Button>
          </div>
        }
      />
      <div className="space-y-4 px-5 py-4">
        {error ? (
          <p className="rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger">
            {error}
          </p>
        ) : null}

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-lg border border-border bg-raised/30 px-3 py-2.5">
            <p className="text-[11px] text-muted">Adresse IP / hôte</p>
            <p
              className="mt-1 truncate font-mono text-xs font-medium text-primary"
              title={address.host}
            >
              {address.host}
            </p>
          </div>
          <div className="rounded-lg border border-border bg-raised/30 px-3 py-2.5">
            <p className="text-[11px] text-muted">Port · Protocole</p>
            <p className="mt-1 font-mono text-xs font-medium text-primary">
              {address.port} · {address.protocol}
            </p>
          </div>
          <div className="rounded-lg border border-border bg-raised/30 px-3 py-2.5">
            <p className="text-[11px] text-muted">Utilisateur</p>
            <p className="mt-1 truncate font-mono text-xs font-medium text-primary">
              {settings?.username ? settings.username : 'Non défini'}
            </p>
          </div>
          <div className="rounded-lg border border-border bg-raised/30 px-3 py-2.5">
            <p className="text-[11px] text-muted">Mot de passe</p>
            <p className="mt-1 font-mono text-xs text-muted">
              {settings?.configured ? '•••••••• (chiffré, non affiché)' : 'Aucun'}
            </p>
          </div>
        </div>

        <div className="grid gap-2 border-t border-border pt-3 text-xs text-muted sm:grid-cols-2 lg:grid-cols-3">
          <p className="flex items-center gap-2">
            <RadioTower size={13} className="text-accent" />
            URL :{' '}
            <code className="truncate text-primary">
              {activeUrl
                ? `${address.protocol.toLowerCase()}://${address.host}:${address.port}`
                : 'Non configuré'}
            </code>
          </p>
          <p>
            Broker local :{' '}
            <span className="text-primary">
              {diagnostics
                ? diagnostics.brokerManaged
                  ? 'Géré par NEXUS'
                  : diagnostics.brokerInstalled
                    ? 'Installé (externe)'
                    : 'Externe'
                : '—'}
            </span>
          </p>
          <p>
            Configuration :{' '}
            <span className="text-primary">{settings?.configured ? 'Enregistrée' : 'Absente'}</span>
          </p>
          <p>
            Messages reçus :{' '}
            <span className="text-primary">{diagnostics?.receivedMessages ?? 0}</span>
            {diagnostics?.rejectedMessages ? ` · rejetés : ${diagnostics.rejectedMessages}` : ''}
          </p>
          <p>
            Dernier message :{' '}
            <span className="text-primary">
              {diagnostics?.lastMessageAt ? formatRelativeTime(diagnostics.lastMessageAt) : 'Aucun'}
            </span>
          </p>
          <p>
            Abonnements :{' '}
            <span className="text-primary">{diagnostics?.subscriptions.length ?? 0}</span>
          </p>
          {diagnostics?.lastError ? (
            <p className="text-danger sm:col-span-2 lg:col-span-3">
              Dernière erreur : {diagnostics.lastError}
            </p>
          ) : null}
          {diagnostics?.lastMessageAt ? (
            <p className="text-[11px] sm:col-span-2 lg:col-span-3">
              Horodatage : {formatDateTime(diagnostics.lastMessageAt)}
            </p>
          ) : null}
        </div>
      </div>
    </Card>
  )
}
