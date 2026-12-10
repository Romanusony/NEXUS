import { useEffect, useState } from 'react'
import { BellRing, Check, Info, Monitor, Moon, Palette, Send, Sun } from 'lucide-react'
import { LANGUAGE_OPTIONS, type Accent, type Language, type Settings, type ThemePreference } from '@shared/schemas/settings'
import { t } from '../i18n'
import { PageHeader } from '../components/page-header'
import { Badge, Button, Card, CardHeader, Segmented, Toggle } from '../components/ui'
import { useAppInfo } from '../hooks/use-app-info'
import { useSettingsStore } from '../store/settings-store'
import { errorMessage, unwrap } from '../lib/api'
import type { MqttDeviceAccess } from '@shared/types/ipc'

const accents: Array<{ value: Accent; label: string; color: string }> = [
  { value: 'cyan', label: 'Cyan', color: '#22D3EE' },
  { value: 'blue', label: 'Bleu', color: '#1D7FD6' },
  { value: 'teal', label: 'Turquoise', color: '#0D9488' }
]

const inputClass =
  'rounded-md border border-border bg-base px-2.5 py-2 text-xs text-primary outline-none focus:border-accent'

function NtfySection({ settings }: { settings: Settings }): React.JSX.Element {
  const update = useSettingsStore((state) => state.update)
  const [server, setServer] = useState(settings.ntfyServer)
  const [topic, setTopic] = useState(settings.ntfyTopic)
  const [busy, setBusy] = useState<'save' | 'test' | null>(null)
  const [status, setStatus] = useState<{ tone: 'success' | 'danger'; message: string } | null>(null)

  const save = async (): Promise<boolean> => {
    setBusy('save')
    try {
      await update({ ntfyServer: server, ntfyTopic: topic })
      setStatus({ tone: 'success', message: 'Configuration NTFY enregistrée.' })
      return true
    } catch (cause) {
      setStatus({ tone: 'danger', message: errorMessage(cause) })
      return false
    } finally {
      setBusy(null)
    }
  }

  const test = async (): Promise<void> => {
    setBusy('test')
    setStatus(null)
    try {
      if (!(await save())) return
      await unwrap(window.nexus.settings.testNtfy())
      setStatus({
        tone: 'success',
        message: 'Notification de test envoyée. Vérifie ton téléphone.'
      })
    } catch (cause) {
      setStatus({ tone: 'danger', message: errorMessage(cause) })
    } finally {
      setBusy(null)
    }
  }

  const toggle = async (enabled: boolean): Promise<void> => {
    setStatus(null)
    try {
      await update({ ntfyEnabled: enabled })
    } catch (cause) {
      setStatus({ tone: 'danger', message: errorMessage(cause) })
    }
  }

  const active = settings.ntfyEnabled && settings.ntfyTopic.trim().length > 0

  return (
    <Card>
      <CardHeader
        title="Notifications téléphone (NTFY)"
        description="Envoie une notification sur ton téléphone lorsqu'une alerte de seuil se déclenche."
        action={
          <Badge tone={active ? 'success' : 'neutral'}>{active ? 'Actives' : 'Inactives'}</Badge>
        }
      />
      <div className="space-y-4 px-5 py-5">
        <div className="flex items-start gap-3 rounded-lg border border-border bg-raised/30 px-3 py-3">
          <BellRing size={16} className="mt-0.5 shrink-0 text-accent" />
          <p className="text-xs leading-relaxed text-muted">
            Installe l'application NTFY sur ton téléphone et abonne-toi au même serveur et au même
            topic. Le topic sert de clé d'accès : choisis-le long et difficile à deviner.
          </p>
        </div>

        <Toggle
          label="Envoyer les alertes par NTFY"
          description="Seuls les déclenchements sont envoyés ; la résolution reste visible dans NEXUS."
          checked={settings.ntfyEnabled}
          disabled={busy !== null}
          onChange={(enabled) => void toggle(enabled)}
        />

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-[11px] text-muted">
            Serveur NTFY
            <input
              type="url"
              value={server}
              maxLength={300}
              spellCheck={false}
              autoComplete="off"
              onChange={(event) => setServer(event.target.value)}
              placeholder="https://ntfy.sh"
              className={inputClass}
            />
          </label>
          <label className="flex flex-col gap-1 text-[11px] text-muted">
            Topic
            <input
              type="text"
              value={topic}
              maxLength={100}
              spellCheck={false}
              autoComplete="off"
              onChange={(event) => setTopic(event.target.value)}
              placeholder="nexus-alertes-xxxxxxxx"
              className={inputClass}
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="subtle" disabled={busy !== null} onClick={() => void save()}>
            <Check size={14} />
            Enregistrer
          </Button>
          <Button
            variant="primary"
            disabled={busy !== null || topic.trim().length === 0}
            onClick={() => void test()}
          >
            <Send size={14} />
            {busy === 'test' ? 'Envoi…' : "Tester l'envoi"}
          </Button>
        </div>

        {status ? (
          <p
            role="status"
            className={`text-xs ${status.tone === 'success' ? 'text-success' : 'text-danger'}`}
          >
            {status.message}
          </p>
        ) : null}
      </div>
    </Card>
  )
}

export function SettingsPage(): React.JSX.Element {
  const settings = useSettingsStore((state) => state.settings)
  const error = useSettingsStore((state) => state.error)
  const update = useSettingsStore((state) => state.update)
  const load = useSettingsStore((state) => state.load)
  const { info } = useAppInfo()
  const [saving, setSaving] = useState<string | null>(null)
  const [backupStatus, setBackupStatus] = useState<string | null>(null)
  const [mqttAccess, setMqttAccess] = useState<MqttDeviceAccess | null>(null)
  const [mqttAccessMessage, setMqttAccessMessage] = useState('')
  const [brokerUrl, setBrokerUrl] = useState('mqtt://127.0.0.1:1883')
  const [mqttUser, setMqttUser] = useState('')
  const [mqttPassword, setMqttPassword] = useState('')
  const [mqttConfigured, setMqttConfigured] = useState(false)
  const [mqttBusy, setMqttBusy] = useState(false)
  const [mqttStatus, setMqttStatus] = useState('')

  const loadMqttAccess = async (): Promise<void> => {
    const result = await window.nexus.mqtt.getDeviceAccess()
    if (result.ok) { setMqttAccess(result.data); setMqttAccessMessage('') }
    else { setMqttAccess(null); setMqttAccessMessage(result.error.message) }
  }
  useEffect(() => {
    let active = true
    void window.nexus.mqtt.getDeviceAccess().then((result) => {
      if (!active) return
      if (result.ok) { setMqttAccess(result.data); setMqttAccessMessage('') }
      else setMqttAccessMessage(result.error.message)
    })
    void window.nexus.mqtt.getSettings().then((result) => {
      if (!active || !result.ok) return
      setBrokerUrl(result.data.brokerUrl)
      setMqttUser(result.data.username)
      setMqttConfigured(result.data.configured)
    })
    return () => { active = false }
  }, [])

  const configureMqtt = async (): Promise<void> => {
    setMqttBusy(true)
    setMqttStatus('')
    setMqttAccess(null)
    try {
      const result = await window.nexus.mqtt.configure({ brokerUrl, username: mqttUser, password: mqttPassword })
      if (!result.ok) throw new Error(result.error.message)
      setMqttConfigured(true)
      setMqttPassword('')
      if (result.data.brokerManaged) {
        setMqttStatus('Broker MQTT connecte (gere par NEXUS).')
        await loadMqttAccess()
      } else {
        setMqttStatus(
          "Connecte au broker MQTT, mais NEXUS ne gere pas ce broker (port deja utilise ou broker externe). Les identifiants partages ESP32 ne peuvent etre generes que si NEXUS demarre son propre Mosquitto : utilise un port local libre (ex. 1883 ou 1884) puis reconnecte."
        )
        setMqttAccessMessage("Identifiants partages indisponibles : broker non gere par NEXUS.")
      }
    } catch (cause) {
      setMqttStatus(errorMessage(cause))
    } finally {
      setMqttBusy(false)
    }
  }

  const disconnectMqtt = async (): Promise<void> => {
    setMqttBusy(true)
    setMqttStatus('')
    try {
      const result = await window.nexus.mqtt.disconnect()
      if (!result.ok) throw new Error(result.error.message)
      setMqttConfigured(false)
      setMqttPassword('')
      setMqttAccess(null)
      setMqttStatus('Broker MQTT deconnecte.')
    } catch (cause) {
      setMqttStatus(errorMessage(cause))
    } finally {
      setMqttBusy(false)
    }
  }

  if (!settings) {
    return <p className="text-sm text-muted">Chargement des paramètres…</p>
  }

  const apply = async (patch: Parameters<typeof update>[0], key: string): Promise<void> => {
    setSaving(key)
    try {
      await update(patch)
    } catch {
      // L'erreur est exposée par le store et affichée sous l'en-tête.
    } finally {
      setSaving(null)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Paramètres"
        description="Préférences locales de NEXUS. Elles sont enregistrées dans la base SQLite."
      />

      {error ? (
        <div className="rounded-lg border border-danger/30 bg-danger/10 px-4 py-3 text-xs text-danger">
          {error}
        </div>
      ) : null}

      <div className="grid gap-4 xl:grid-cols-[1.3fr_1fr]">
        <Card>
          <CardHeader
            title="Apparence"
            description="Thème et couleur d'accentuation de l'interface."
          />
          <div className="space-y-5 px-5 py-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium">Thème</p>
                <p className="text-xs text-muted">Suit Windows ou reste fixe.</p>
              </div>
              <Segmented<ThemePreference>
                value={settings.theme}
                disabled={saving === 'theme'}
                onChange={(theme) => void apply({ theme }, 'theme')}
                options={[
                  { value: 'dark', label: 'Sombre', icon: Moon },
                  { value: 'light', label: 'Clair', icon: Sun },
                  { value: 'system', label: 'Système', icon: Monitor }
                ]}
              />
            </div>

            <div className="border-t border-border pt-5">
              <div className="flex items-center gap-2">
                <Palette size={15} className="text-muted" />
                <p className="text-sm font-medium">Couleur d'accentuation</p>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {accents.map((accent) => {
                  const active = settings.accent === accent.value
                  return (
                    <button
                      key={accent.value}
                      type="button"
                      aria-pressed={active}
                      disabled={saving === 'accent'}
                      onClick={() => void apply({ accent: accent.value, customAccent: null }, 'accent')}
                      className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs transition-colors ${
                        active
                          ? 'border-accent bg-accent-soft font-semibold text-accent'
                          : 'border-border text-muted hover:text-text'
                      }`}
                    >
                      <span
                        className="size-3.5 rounded-full"
                        style={{ backgroundColor: accent.color }}
                      />
                      {accent.label}
                      {active ? <Check size={13} /> : null}
                    </button>
                  )
                })}
              </div>
              <p className="mt-5 text-xs font-medium text-text">Mes 5 couleurs favorites</p>
              <p className="mt-1 text-[11px] text-muted">Modifie une pastille avec le sélecteur, puis clique dessus pour l’utiliser.</p>
              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
                {settings.favoriteAccentColors.map((color, index) => {
                  const active = settings.customAccent?.toUpperCase() === color.toUpperCase()
                  return (
                    <div key={index} className={`flex min-w-0 flex-col gap-2 rounded-lg border p-2 ${active ? 'border-accent bg-accent-soft' : 'border-border bg-raised/30'}`}>
                      <button
                        type="button"
                        aria-label={`Utiliser la couleur favorite ${index + 1}`}
                        aria-pressed={active}
                        disabled={saving === 'accent'}
                        onClick={() => void apply({ customAccent: color }, 'accent')}
                        className="flex min-w-0 items-center gap-2 text-left text-xs font-medium text-text"
                      >
                        <span className="size-5 shrink-0 rounded-full border border-border" style={{ backgroundColor: color }} />
                        <span className="truncate">Couleur {index + 1}</span>
                        {active ? <Check size={13} className="ml-auto shrink-0 text-accent" /> : null}
                      </button>
                      <input
                        aria-label={`Modifier la couleur favorite ${index + 1}`}
                        type="color"
                        value={color}
                        disabled={saving === `favoriteAccentColors-${index}`}
                        onChange={(event) => {
                          const next = [...settings.favoriteAccentColors]
                          next[index] = event.target.value
                          void apply({ favoriteAccentColors: next, customAccent: event.target.value }, `favoriteAccentColors-${index}`)
                        }}
                        className="h-8 w-full cursor-pointer rounded border border-border bg-transparent p-1"
                      />
                    </div>
                  )
                })}
              </div>
              <label className="mt-4 flex w-fit items-center gap-3 text-xs text-muted">
                Couleur libre
                <input
                  aria-label="Couleur libre"
                  type="color"
                  value={settings.customAccent ?? '#22D3EE'}
                  onChange={(event) => void apply({ customAccent: event.target.value }, 'accent')}
                  className="size-9 cursor-pointer rounded border border-border bg-transparent p-1"
                />
              </label>
            </div>
          </div>
        </Card>

        <Card>
          <CardHeader title="Comportement" description="Démarrage et fermeture de NEXUS." />
          <div className="divide-y divide-border px-5">
            <Toggle
              label="Réduire dans la zone de notification"
              description="Fermer la fenêtre laisse NEXUS actif en arrière-plan."
              checked={settings.closeToTray}
              onChange={(closeToTray) => void apply({ closeToTray }, 'closeToTray')}
            />
            <Toggle
              label="Lancer au démarrage de Windows"
              description="L'application démarre discrètement avec la session."
              checked={settings.startAtLogin}
              onChange={(startAtLogin) => void apply({ startAtLogin }, 'startAtLogin')}
            />
          </div>
        </Card>
      </div>

      <Card>
        <CardHeader
          title="MQTT (broker et appareils)"
          description="Configuration du broker local et identifiants partages pour les ESP32. Les diagnostics reseau restent dans Diagnostics."
          action={<Button variant="subtle" onClick={() => void loadMqttAccess()}>Actualiser</Button>}
        />
        <div className="space-y-4 px-5 py-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1.5 text-xs text-muted">
              Adresse du broker
              <input value={brokerUrl} onChange={(e) => setBrokerUrl(e.target.value)} placeholder="mqtt://127.0.0.1:1883" className="w-full rounded-lg border border-border bg-raised px-3 py-2 text-text outline-none focus:border-accent" />
            </label>
            <label className="space-y-1.5 text-xs text-muted">
              Nom d'utilisateur MQTT
              <input value={mqttUser} onChange={(e) => setMqttUser(e.target.value)} autoComplete="username" className="w-full rounded-lg border border-border bg-raised px-3 py-2 text-text outline-none focus:border-accent" />
            </label>
            <label className="space-y-1.5 text-xs text-muted sm:col-span-2">
              Mot de passe MQTT {mqttConfigured ? '(saisis-le a nouveau pour modifier les identifiants)' : ''}
              <input type="password" value={mqttPassword} onChange={(e) => setMqttPassword(e.target.value)} autoComplete="new-password" className="w-full rounded-lg border border-border bg-raised px-3 py-2 text-text outline-none focus:border-accent" />
            </label>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" onClick={() => void configureMqtt()} disabled={mqttBusy || !brokerUrl || !mqttUser || !mqttPassword}>
              {mqttBusy ? 'Connexion...' : 'Enregistrer et connecter'}
            </Button>
            {mqttConfigured ? <Button variant="subtle" onClick={() => void disconnectMqtt()} disabled={mqttBusy}>Deconnecter</Button> : null}
            {mqttStatus ? <p role="status" className="self-center text-xs text-muted">{mqttStatus}</p> : null}
          </div>
          <div className="grid gap-2 border-t border-border pt-3 text-xs sm:grid-cols-2">
            {mqttAccess ? <>
              <p>Broker (appareils) : <code>{mqttAccess.host}:{mqttAccess.port}</code></p>
              <p>Utilisateur partage : <code>{mqttAccess.username}</code></p>
              <p className="flex items-center gap-2">Mot de passe : <code>********</code><Button variant="subtle" onClick={() => void window.nexus.clipboard.writeText(mqttAccess!.password)}>Copier</Button></p>
              <p className="text-muted">A renseigner dans le firmware ESP32 (clientId unique par appareil).</p>
            </> : <div className="text-muted sm:col-span-2 space-y-1">
              <p>{mqttAccessMessage || 'Connecte NEXUS au broker MQTT pour generer le compte partage.'}</p>
              <p className="text-[11px]">Pour generer les identifiants partages, utilise une adresse locale libre (ex. <code>mqtt://127.0.0.1:1883</code> ou <code>1884</code>) : NEXUS doit demarrer son propre Mosquitto pour provisionner le compte/ACL.</p>
            </div>}
          </div>
        </div>
      </Card>

      <NtfySection settings={settings} />

      <Card>
        <CardHeader
          title="Sauvegarde NEXUS"
          description="Exporte/importe les reglages et tableaux de bord (JSON), ou sauvegarde/restaure la base complete (SQLite)."
        />
        <div className="flex flex-wrap gap-2 px-5 py-4">
          <Button
            variant="subtle"
            onClick={() =>
              void window.nexus.backup
                .exportApp()
                .then(async (result) => {
                  if (!result.ok) setBackupStatus(result.error.message)
                  else setBackupStatus(result.data.canceled ? 'Export annule.' : `Reglages exportes${result.data.path ? ' : ' + result.data.path : '.'}`)
                })
                .catch((cause: unknown) => setBackupStatus(errorMessage(cause)))
            }
          >
            Exporter reglages
          </Button>
          <Button
            variant="subtle"
            onClick={() =>
              void window.nexus.backup
                .importApp()
                .then(async (result) => {
                  if (!result.ok) setBackupStatus(result.error.message)
                  else if (result.data.canceled) setBackupStatus('Import annule.')
                  else {
                    await load()
                    setBackupStatus('Reglages importes. Recharge la page Tableaux de bord si besoin.')
                  }
                })
                .catch((cause: unknown) => setBackupStatus(errorMessage(cause)))
            }
          >
            Importer reglages
          </Button>
          <Button
            variant="subtle"
            onClick={() =>
              void window.nexus.backup
                .export()
                .then((result) => {
                  if (!result.ok) setBackupStatus(result.error.message)
                  else setBackupStatus(result.data.canceled ? 'Sauvegarde annulee.' : 'Sauvegarde creee.')
                })
                .catch((cause: unknown) => setBackupStatus(errorMessage(cause)))
            }
          >
            Sauvegarder la base
          </Button>
          <Button
            variant="subtle"
            onClick={() =>
              void window.nexus.backup
                .restore()
                .then((result) => {
                  if (!result.ok) setBackupStatus(result.error.message)
                  else if (result.data.canceled) setBackupStatus('Restauration annulee.')
                  else setBackupStatus('Redemarrage pour appliquer la sauvegarde...')
                })
                .catch((cause: unknown) => setBackupStatus(errorMessage(cause)))
            }
          >
            Restaurer une sauvegarde
          </Button>
          {backupStatus ? (
            <p role="status" className="self-center text-xs text-muted">
              {backupStatus}
            </p>
          ) : null}
        </div>
      </Card>

      <Card>
        <CardHeader
          title="Rétention des données"
          description="Durée de conservation des mesures et des événements d'alerte sur cet appareil."
        />
        <div className="grid gap-4 px-5 py-5 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-xs text-muted">
            Historique des mesures (jours)
            <input
              type="number"
              min={1}
              max={3650}
              value={settings.telemetryRetentionDays}
              disabled={saving === 'telemetryRetentionDays'}
              onChange={(event) => {
                const value = Number(event.target.value)
                if (Number.isInteger(value) && value >= 1 && value <= 3650) {
                  void apply({ telemetryRetentionDays: value }, 'telemetryRetentionDays')
                }
              }}
              className={inputClass}
            />
          </label>
          <label className="flex flex-col gap-1 text-xs text-muted">
            Événements d'alerte (jours)
            <input
              type="number"
              min={1}
              max={3650}
              value={settings.alertRetentionDays}
              disabled={saving === 'alertRetentionDays'}
              onChange={(event) => {
                const value = Number(event.target.value)
                if (Number.isInteger(value) && value >= 1 && value <= 3650) {
                  void apply({ alertRetentionDays: value }, 'alertRetentionDays')
                }
              }}
              className={inputClass}
            />
          </label>
        </div>
      </Card>

      <Card>
        <CardHeader
          title="Rappel planifié"
          description="Notification locale quotidienne, même sans fenêtre NEXUS ouverte."
        />
        <div className="space-y-3 px-5 py-4">
          <Toggle
            label="Activer le rappel quotidien"
            checked={settings.scheduledNotificationEnabled}
            onChange={(enabled) =>
              void apply({ scheduledNotificationEnabled: enabled }, 'scheduledNotificationEnabled')
            }
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-xs text-muted">
              Heure locale
              <input
                type="time"
                value={settings.scheduledNotificationTime}
                onChange={(event) =>
                  void apply(
                    { scheduledNotificationTime: event.target.value },
                    'scheduledNotificationTime'
                  )
                }
                className={inputClass}
              />
            </label>
            <label className="flex flex-col gap-1 text-xs text-muted">
              Message
              <input
                maxLength={240}
                value={settings.scheduledNotificationMessage}
                onChange={(event) =>
                  void apply(
                    { scheduledNotificationMessage: event.target.value },
                    'scheduledNotificationMessage'
                  )
                }
                className={inputClass}
              />
            </label>
          </div>
          <div className="flex flex-wrap gap-2">
            {['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'].map((day, index) => {
              const active = settings.scheduledNotificationDays.includes(index)
              return (
                <button
                  key={day}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    const days = active
                      ? settings.scheduledNotificationDays.filter((value) => value !== index)
                      : [...settings.scheduledNotificationDays, index].sort()
                    void apply({ scheduledNotificationDays: days }, 'scheduledNotificationDays')
                  }}
                  className={`rounded-md border px-2.5 py-1.5 text-xs ${active ? 'border-accent bg-accent-soft text-accent' : 'border-border text-muted'}`}
                >
                  {day}
                </button>
              )
            })}
          </div>
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title={t(settings.language, 'settings.language.title')} description={t(settings.language, 'settings.language.description')} />
          <div className="space-y-3 px-5 py-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium">{LANGUAGE_OPTIONS.find((option) => option.value === settings.language)?.label ?? 'Fran?ais'}</p>
                <p className="text-xs text-muted">{t(settings.language, 'settings.language.note')}</p>
              </div>
              {settings.language === 'fr' ? <Badge tone="neutral">{t(settings.language, 'settings.language.default')}</Badge> : null}
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {LANGUAGE_OPTIONS.map((option) => {
                const active = option.value === settings.language
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => void apply({ language: option.value as Language }, 'language')}
                    className={`rounded-md border px-3 py-2 text-sm transition-colors ${active ? 'border-accent bg-accent-soft text-accent font-medium' : 'border-border text-muted hover:text-text'}`}
                  >
                    {option.label}
                  </button>
                )
              })}
            </div>
          </div>
        </Card>

        <Card>
          <CardHeader title="À propos" description="Informations de version et d'environnement." />
          <dl className="divide-y divide-border text-xs">
            {[
              ['Application', info ? `${info.name} ${info.version}` : '—'],
              ['Electron', info?.versions.electron ?? '—'],
              ['Chromium', info?.versions.chrome ?? '—'],
              ['Node.js', info?.versions.node ?? '—'],
              ['Plateforme', info ? `${info.platform} ${info.arch}` : '—']
            ].map(([label, value]) => (
              <div key={label} className="flex items-center justify-between gap-4 px-5 py-2.5">
                <dt className="text-muted">{label}</dt>
                <dd className="font-mono text-[11px]">{value}</dd>
              </div>
            ))}
          </dl>
        </Card>
      </div>

      <Card>
        <CardHeader
          title="Données et confidentialité"
          description="NEXUS fonctionne hors ligne, sauf si tu actives NTFY."
        />
        <div className="flex items-start gap-3 px-5 py-4">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent">
            <Info size={17} strokeWidth={1.8} />
          </span>
          <div>
            <p className="text-sm font-medium">Aucune donnée envoyée à l'extérieur par défaut</p>
            <p className="mt-1 break-all text-xs leading-relaxed text-muted">
              Données stockées dans {info?.userDataPath ?? 'le dossier utilisateur de NEXUS'}. Aucun
              compte, aucun service cloud, aucune télémétrie. Si tu actives les notifications NTFY,
              seuls les événements d'alerte (appareil, mesure, seuil, valeur et date) sont envoyés
              au serveur NTFY que tu as configuré.
            </p>
          </div>
        </div>
      </Card>
    </div>
  )
}
