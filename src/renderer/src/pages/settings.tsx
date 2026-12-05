import { useState } from 'react'
import { Check, Info, Monitor, Moon, Palette, Sun } from 'lucide-react'
import type { Accent, ThemePreference } from '@shared/schemas/settings'
import { PageHeader } from '../components/page-header'
import { Badge, Card, CardHeader, Segmented, Toggle } from '../components/ui'
import { useAppInfo } from '../hooks/use-app-info'
import { useSettingsStore } from '../store/settings-store'

const accents: Array<{ value: Accent; label: string; color: string }> = [
  { value: 'cyan', label: 'Cyan', color: '#22D3EE' },
  { value: 'blue', label: 'Bleu', color: '#1D7FD6' },
  { value: 'teal', label: 'Turquoise', color: '#0D9488' }
]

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
        <CardHeader title="Données et confidentialité" description="NEXUS fonctionne hors ligne." />
        <div className="flex items-start gap-3 px-5 py-4">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent">
            <Info size={17} strokeWidth={1.8} />
          </span>
          <div>
            <p className="text-sm font-medium">Aucune donnée envoyée à l'extérieur</p>
            <p className="mt-1 break-all text-xs leading-relaxed text-muted">
              Données stockées dans {info?.userDataPath ?? 'le dossier utilisateur de NEXUS'}. Aucun
              compte, aucun service cloud, aucune télémétrie.
            </p>
          </div>
        </div>
      </Card>
    </div>
  )
}
