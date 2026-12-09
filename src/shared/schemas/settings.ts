import { z } from 'zod'

export const themePreferenceSchema = z.enum(['dark', 'light', 'system'])
export const resolvedThemeSchema = z.enum(['dark', 'light'])
export const accentSchema = z.enum(['cyan', 'blue', 'teal'])
export const languageSchema = z.enum(['fr'])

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

const settingsObjectSchema = z.object({
  theme: themePreferenceSchema,
  accent: accentSchema,
  customAccent: z.string().regex(/^#[0-9A-Fa-f]{6}$/).nullable(),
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
  scheduledNotificationDays: z.array(z.number().int().min(0).max(6)).max(7)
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
  scheduledNotificationMessage: 'Vérifie tes appareils NEXUS.',
  scheduledNotificationDays: [0, 1, 2, 3, 4, 5, 6]
}

export function resolveTheme(
  preference: ThemePreference,
  systemPrefersDark: boolean
): ResolvedTheme {
  return preference === 'system' ? (systemPrefersDark ? 'dark' : 'light') : preference
}
