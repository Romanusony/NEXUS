import type { Language } from '@shared/schemas/settings'
import fr from './fr.json'

export const messages: Record<Language, Record<string, string>> = { fr }

export function t(_language: Language | undefined, key: string): string {
  return messages.fr[key] ?? key
}
