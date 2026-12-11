import { z } from 'zod'

export const themePreferenceSchema = z.enum(['dark', 'light', 'system'])
export const resolvedThemeSchema = z.enum(['dark', 'light'])
export const accentSchema = z.enum(['cyan', 'blue', 'teal'])
export const languageSchema = z.enum(['fr', 'en', 'es', 'de', 'it', 'pt'])

export const LANGUAGE_OPTIONS = [
  { value: 'fr', label: 'Français' },
  { value: 'en', label: 'English' },
  { value: 'es', label: 'Español' },
  { value: 'de', label: 'Deutsch' },
  { value: 'it', label: 'Italiano' },
  { value: 'pt', label: 'Português' }
] as const
export const DEFAULT_FAVORITE_ACCENT_COLORS = [
  '#8B5CF6', '#F97316', '#22C55E', '#EC4899', '#EF4444'
] as const

const ntfyServerSchema = z
  .string()
  .trim()
  .min(1, 'Adresse NTFY requise.')
  .max(300)
  .refine((value) => {
    try {
      const url = new URL(value)
      return url.protocol === 'http:' || url.protocol === 'https:'
    } catch {
      return false
    }
  }, 'Adresse NTFY invalide : utilise une URL http(s).')

const ntfyTopicSchema = z
  .string()
  .trim()
  .max(100)
  .regex(
    /^[A-Za-z0-9_-]*$/,
    'Topic NTFY invalide : lettres, chiffres, tirets et underscores uniquement.'
  )

const wledStripSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().trim().min(1).max(60),
  host: z.string().trim().min(1).max(64),
  groupId: z.string().max(64).nullable(),
  projectId: z.string().max(64).nullable().default(null),
  favorites: z.array(z.number().int().min(1).max(250)).max(250).default([]),
  presets: z.array(z.object({
    id: z.number().int().min(1).max(250),
    name: z.string().trim().min(1).max(120)
  })).max(250).default([])
})

const wledGroupSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().trim().min(1).max(60)
})

const settingsObjectSchema = z.object({
  theme: themePreferenceSchema,
  accent: accentSchema,
  customAccent: z.string().regex(/^#[0-9A-Fa-f]{6}$/).nullable(),
  favoriteAccentColors: z.array(z.string().regex(/^#[0-9A-Fa-f]{6}$/)).length(5),
  closeToTray: z.boolean(),
  startAtLogin: z.boolean(),
  language: languageSchema,
  ntfyEnabled: z.boolean(),
  ntfyServer: ntfyServerSchema,
  ntfyTopic: ntfyTopicSchema,
  telemetryRetentionDays: z.number().int().min(1).max(3650),
  alertRetentionDays: z.number().int().min(1).max(3650),
  scheduledNotificationEnabled: z.boolean(),
  scheduledNotificationTime: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/),
  scheduledNotificationMessage: z.string().trim().min(1).max(240),
  scheduledNotificationDays: z.array(z.number().int().min(0).max(6)).max(7),
  wledHost: z.string().trim().max(64),
  wledFavorites: z.array(z.number().int().min(1).max(250)).max(250),
  wledStrips: z.array(wledStripSchema).max(50),
  wledGroups: z.array(wledGroupSchema).max(50)
})

export const settingsSchema = settingsObjectSchema.superRefine((value, context) => {
  if (value.ntfyEnabled && value.ntfyTopic.length === 0) {
    context.addIssue({
      code: 'custom',
      path: ['ntfyTopic'],
      message: 'Renseigne un topic NTFY pour activer les notifications.'
    })
  }
})

export const settingsPatchSchema = settingsObjectSchema.partial()

export type ThemePreference = z.infer<typeof themePreferenceSchema>
export type ResolvedTheme = z.infer<typeof resolvedThemeSchema>
export type Accent = z.infer<typeof accentSchema>
export type Language = z.infer<typeof languageSchema>
export type Settings = z.infer<typeof settingsObjectSchema>
export type SettingsPatch = z.infer<typeof settingsPatchSchema>

export const DEFAULT_SETTINGS: Settings = {
  theme: 'dark',
  accent: 'cyan',
  customAccent: null,
  favoriteAccentColors: [...DEFAULT_FAVORITE_ACCENT_COLORS],
  closeToTray: true,
  startAtLogin: false,
  language: 'fr',
  ntfyEnabled: false,
  ntfyServer: 'https://ntfy.sh',
  ntfyTopic: '',
  telemetryRetentionDays: 30,
  alertRetentionDays: 90,
  scheduledNotificationEnabled: false,
  scheduledNotificationTime: '09:00',
  scheduledNotificationMessage: 'Verifie tes appareils NEXUS.',
  scheduledNotificationDays: [0, 1, 2, 3, 4, 5, 6],
  wledHost: '',
  wledFavorites: [],
  wledStrips: [],
  wledGroups: []
}

export function resolveTheme(
  preference: ThemePreference,
  systemPrefersDark: boolean
): ResolvedTheme {
  return preference === 'system' ? (systemPrefersDark ? 'dark' : 'light') : preference
}
