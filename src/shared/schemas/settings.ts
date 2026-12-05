import { z } from 'zod'

export const themePreferenceSchema = z.enum(['dark', 'light', 'system'])
export const resolvedThemeSchema = z.enum(['dark', 'light'])
export const accentSchema = z.enum(['cyan', 'blue', 'teal'])
export const languageSchema = z.enum(['fr'])

export const settingsSchema = z.object({
  theme: themePreferenceSchema,
  accent: accentSchema,
  closeToTray: z.boolean(),
  startAtLogin: z.boolean(),
  language: languageSchema
})

export const settingsPatchSchema = settingsSchema.partial()

export type ThemePreference = z.infer<typeof themePreferenceSchema>
export type ResolvedTheme = z.infer<typeof resolvedThemeSchema>
export type Accent = z.infer<typeof accentSchema>
export type Language = z.infer<typeof languageSchema>
export type Settings = z.infer<typeof settingsSchema>
export type SettingsPatch = z.infer<typeof settingsPatchSchema>

export const DEFAULT_SETTINGS: Settings = {
  theme: 'dark',
  accent: 'cyan',
  closeToTray: true,
  startAtLogin: false,
  language: 'fr'
}

export function resolveTheme(
  preference: ThemePreference,
  systemPrefersDark: boolean
): ResolvedTheme {
  if (preference === 'system') {
    return systemPrefersDark ? 'dark' : 'light'
  }
  return preference
}
