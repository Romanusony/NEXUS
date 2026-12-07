import { useState } from 'react'
import { BellRing, Check, Info, Monitor, Moon, Palette, Send, Sun } from 'lucide-react'
import type { Accent, Settings, ThemePreference } from '@shared/schemas/settings'
import { PageHeader } from '../components/page-header'
import { Badge, Button, Card, CardHeader, Segmented, Toggle } from '../components/ui'
import { useAppInfo } from '../hooks/use-app-info'
import { useSettingsStore } from '../store/settings-store'
import { errorMessage, unwrap } from '../lib/api'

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
      setStatus({ tone: 'success', message: 'Notification de test envoyée. Vérifie ton téléphone.' })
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
          <Badge tone={active ? 'success' : 'neutral'}>
            {active ? 'Actives' : 'Inactives'}
          </Badge>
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
  const { info } = useAppInfo()
  const [saving, setSaving] = useState<string | null>(null)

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
                      onClick={() => void apply({ accent: accent.value }, 'accent')}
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

      <NtfySection settings={settings} />

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Langue" description="Langue de l'interface." />
          <div className="flex items-center justify-between px-5 py-4">
            <div>
              <p className="text-sm font-medium">Français</p>
              <p className="text-xs text-muted">Interface conçue en français, prête pour l'i18n.</p>
            </div>
            <Badge tone="neutral">Par défaut</Badge>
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
