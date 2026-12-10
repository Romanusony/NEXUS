import { describe, expect, it } from 'vitest'
import {
  DEFAULT_SETTINGS,
  resolveTheme,
  settingsPatchSchema,
  settingsSchema
} from '../src/shared/schemas/settings'

describe('settings schema', () => {
  it('accepte les paramètres par défaut', () => {
    expect(settingsSchema.parse(DEFAULT_SETTINGS)).toEqual(DEFAULT_SETTINGS)
  })

  it('applique des valeurs par défaut cohérentes', () => {
    expect(DEFAULT_SETTINGS).toMatchObject({
      theme: 'dark',
      accent: 'cyan',
      closeToTray: true,
      startAtLogin: false,
      language: 'fr'
    })
  })

  it('rejette un thème inconnu', () => {
    expect(settingsPatchSchema.safeParse({ theme: 'neon' }).success).toBe(false)
  })

  it('rejette un accent inconnu', () => {
    expect(settingsPatchSchema.safeParse({ accent: 'magenta' }).success).toBe(false)
  })

  it('accepte une mise à jour partielle valide', () => {
    expect(settingsPatchSchema.parse({ theme: 'light' })).toEqual({
      theme: 'light',
      favoriteAccentColors: ['#8B5CF6', '#F97316', '#22C55E', '#EC4899', '#EF4444'],
      wledHost: '',
      wledFavorites: [],
      wledStrips: [],
      wledGroups: []
    })
  })

  it('valide la configuration NTFY', () => {
    expect(settingsPatchSchema.safeParse({ ntfyServer: 'pas-une-url' }).success).toBe(false)
    expect(settingsPatchSchema.safeParse({ ntfyTopic: 'topic invalide!' }).success).toBe(false)
    expect(
      settingsSchema.safeParse({ ...DEFAULT_SETTINGS, ntfyEnabled: true, ntfyTopic: '' }).success
    ).toBe(false)
    expect(
      settingsSchema.safeParse({
        ...DEFAULT_SETTINGS,
        ntfyEnabled: true,
        ntfyTopic: 'nexus-alertes-test'
      }).success
    ).toBe(true)
  })

  it('résout le thème système selon la préférence de Windows', () => {
    expect(resolveTheme('system', true)).toBe('dark')
    expect(resolveTheme('system', false)).toBe('light')
    expect(resolveTheme('dark', false)).toBe('dark')
    expect(resolveTheme('light', true)).toBe('light')
  })
})
