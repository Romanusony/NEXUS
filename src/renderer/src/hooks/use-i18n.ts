import { useSettingsStore } from '../store/settings-store'
import { t as translate } from '../i18n'
import type { Language } from '@shared/schemas/settings'

export function useI18n(): { lang: Language; t: (key: string) => string } {
  const lang = useSettingsStore((s) => s.settings?.language ?? 'fr')
  return { lang, t: (key: string) => translate(lang, key) }
}
