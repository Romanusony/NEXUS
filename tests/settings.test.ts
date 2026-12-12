import { describe, expect, it } from 'vitest'
import {
  DEFAULT_SETTINGS,
  resolveTheme,
  settingsPatchSchema,
  settingsSchema
} from '../src/shared/schemas/settings'

describe('settings schema', () => {
  it('accepte les parametres par defaut', () => {
    expect(settingsSchema.parse(DEFAULT_SETTINGS)).toEqual(DEFAULT_SETTINGS)
  })

  it('applique des valeurs par defaut coherentes', () => {
    expect(DEFAULT_SETTINGS).toMatchObject({
      theme: 'dark',
      accent: 'cyan',
      closeToTray: true,
      startAtLogin: false,
      language: 'fr'
    })
  })

  it('n accepte que le francais', () => {
    expect(settingsPatchSchema.parse({ language: 'fr' })).toEqual({ language: 'fr' })
    expect(settingsPatchSchema.parse({ language: 'en' })).toEqual({ language: 'fr' })
    expect(settingsPatchSchema.safeParse({ language: 'jp' }).success).toBe(false)
  })

  it('rejette un thÃƒÂ¨me inconnu', () => {
    expect(settingsPatchSchema.safeParse({ theme: 'neon' }).success).toBe(false)
  })

  it('rejette un accent inconnu', () => {
    expect(settingsPatchSchema.safeParse({ accent: 'magenta' }).success).toBe(false)
  })

  it('accepte une mise a jour partielle valide', () => {
    expect(settingsPatchSchema.parse({ theme: 'light' })).toEqual({ theme: 'light' })
  })

  it('ne reinitialise pas les champs WLED omis dans un patch', () => {
    const patch = settingsPatchSchema.parse({ wledGroups: [{ id: 'g1', name: 'Salon' }] })
    expect(patch).toEqual({ wledGroups: [{ id: 'g1', name: 'Salon' }] })
    expect(patch).not.toHaveProperty('wledStrips')
    expect(patch).not.toHaveProperty('wledFavorites')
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

  it('rÃƒÂ©sout le thÃƒÂ¨me systÃƒÂ¨me selon la prÃƒÂ©fÃƒÂ©rence de Windows', () => {
    expect(resolveTheme('system', true)).toBe('dark')
    expect(resolveTheme('system', false)).toBe('light')
    expect(resolveTheme('dark', false)).toBe('dark')
    expect(resolveTheme('light', true)).toBe('light')
  })
})
