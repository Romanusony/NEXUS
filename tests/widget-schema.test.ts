import { describe, expect, it } from 'vitest'
import {
  dashboardLayoutItemSchema,
  dashboardLayoutSchema,
  dashboardWidgetConfigSchema,
  validateWidgetConfig
} from '../src/shared/schemas/dashboard'

const DEVICE_ID = '11111111-1111-4111-8111-111111111111'

function metricItem(config: Record<string, unknown> = {}, overrides: Record<string, unknown> = {}) {
  return {
    i: 'w1',
    x: 0,
    y: 0,
    w: 3,
    h: 3,
    type: 'metric',
    config: { deviceId: DEVICE_ID, metricKey: 'temperature', ...config },
    ...overrides
  }
}

function messages(result: { success: boolean; error?: { issues: Array<{ message: string }> } }): string {
  return result.error?.issues.map((issue) => issue.message).join(' | ') ?? ''
}

describe('schémas de widgets', () => {
  it('accepte une mesure complète', () => {
    expect(dashboardLayoutItemSchema.safeParse(metricItem()).success).toBe(true)
  })

  it('refuse une mesure sans appareil ou sans métrique avec un message précis', () => {
    const noDevice = dashboardLayoutItemSchema.safeParse(metricItem({ deviceId: undefined }))
    expect(noDevice.success).toBe(false)
    expect(messages(noDevice)).toContain('Choisis un appareil.')

    const noMetric = dashboardLayoutItemSchema.safeParse(metricItem({ metricKey: undefined }))
    expect(noMetric.success).toBe(false)
    expect(messages(noMetric)).toContain('Choisis une métrique.')
  })

  it('accepte une valeur interne sans appareil', () => {
    const result = dashboardLayoutItemSchema.safeParse(
      metricItem({ deviceId: undefined, metricKey: undefined, source: 'internal', internalKey: 'devices-total' })
    )
    expect(result.success).toBe(true)
  })

  it('refuse une valeur interne sans clé', () => {
    const result = dashboardLayoutItemSchema.safeParse(
      metricItem({ deviceId: undefined, metricKey: undefined, source: 'internal' })
    )
    expect(result.success).toBe(false)
    expect(messages(result)).toContain('Choisis une valeur interne.')
  })

  it('accepte une valeur interne pour une jauge ou un indicateur', () => {
    for (const type of ['gauge', 'indicator'] as const) {
      const result = dashboardLayoutItemSchema.safeParse({
        i: 'w1',
        x: 0,
        y: 0,
        w: 4,
        h: 3,
        type,
        config: { source: 'internal', internalKey: 'devices-online', min: 0, max: 10 }
      })
      expect(result.success).toBe(true)
    }
  })

  it('refuse une jauge dont le minimum dépasse le maximum', () => {
    const result = dashboardLayoutItemSchema.safeParse({
      i: 'w1',
      x: 0,
      y: 0,
      w: 4,
      h: 5,
      type: 'gauge',
      config: { deviceId: DEVICE_ID, metricKey: 'temperature', min: 50, max: 10 }
    })
    expect(result.success).toBe(false)
    expect(messages(result)).toContain('minimum de la jauge doit être inférieur')
  })

  it('refuse des seuils incohérents', () => {
    const result = validateWidgetConfig('indicator', {
      deviceId: DEVICE_ID,
      metricKey: 'temperature',
      warning: 30,
      danger: 20
    })
    expect(result).toContain('L’avertissement doit être inférieur au seuil de danger.')

    const below = validateWidgetConfig('indicator', {
      deviceId: DEVICE_ID,
      metricKey: 'temperature',
      warning: 10,
      danger: 20,
      direction: 'below'
    })
    expect(below.some((message) => message.includes('supérieur au danger'))).toBe(true)
  })

  it('refuse une image non http(s)', () => {
    const dangerous = dashboardLayoutItemSchema.safeParse({
      i: 'w1',
      x: 0,
      y: 0,
      w: 5,
      h: 5,
      type: 'image',
      config: { imageUrl: 'javascript:alert(1)' }
    })
    expect(dangerous.success).toBe(false)
    expect(messages(dangerous)).toContain('Image invalide')

    const file = dashboardLayoutItemSchema.safeParse({
      i: 'w1',
      x: 0,
      y: 0,
      w: 5,
      h: 5,
      type: 'image',
      config: { imageUrl: 'file:///C:/secret.png' }
    })
    expect(file.success).toBe(false)

    const valid = dashboardLayoutItemSchema.safeParse({
      i: 'w1',
      x: 0,
      y: 0,
      w: 5,
      h: 5,
      type: 'image',
      config: { imageUrl: 'https://exemple.fr/photo.jpg' }
    })
    expect(valid.success).toBe(true)
  })

  it('refuse une commande sans commande sélectionnée', () => {
    const result = dashboardLayoutItemSchema.safeParse({
      i: 'w1',
      x: 0,
      y: 0,
      w: 3,
      h: 3,
      type: 'command',
      config: { deviceId: DEVICE_ID }
    })
    expect(result.success).toBe(false)
    expect(messages(result)).toContain('Choisis une commande.')
  })

  it('refuse un style inconnu grâce au mode strict', () => {
    const result = dashboardWidgetConfigSchema.safeParse({
      deviceId: DEVICE_ID,
      metricKey: 'temperature',
      accent: 'neon'
    })
    expect(result.success).toBe(false)

    const extra = dashboardWidgetConfigSchema.safeParse({
      deviceId: DEVICE_ID,
      metricKey: 'temperature',
      script: 'alert(1)'
    })
    expect(extra.success).toBe(false)
  })

  it('refuse deux widgets avec le même identifiant', () => {
    const result = dashboardLayoutSchema.safeParse([metricItem(), metricItem()])
    expect(result.success).toBe(false)
    expect(messages(result)).toContain('Identifiant de widget en double.')
  })
})
