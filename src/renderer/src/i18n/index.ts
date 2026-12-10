import type { Language } from '@shared/schemas/settings'
import fr from './fr.json'
import en from './en.json'
import es from './es.json'
import de from './de.json'
import it from './it.json'
import pt from './pt.json'

export const messages: Record<Language, Record<string, string>> = { fr, en, es, de, it, pt }

export function t(language: Language | undefined, key: string): string {
  const lang = language && messages[language] ? language : 'fr'
  return messages[lang][key] ?? messages.fr[key] ?? key
}
