import { z } from 'zod'

export const WIDGET_TYPES = [
  'metric',
  'gauge',
  'indicator',
  'telemetry-chart',
  'table',
  'image',
  'command',
  'device-status',
  'stat-devices',
  'stat-mqtt',
  'govee-control',
  'usb-metric',
  'wled-control'
] as const

export const dashboardWidgetTypeSchema = z.enum(WIDGET_TYPES)

export const WIDGET_INTERNAL_KEYS = [
  'devices-total',
  'devices-online',
  'mqtt-status',
  'mqtt-received'
] as const

export const dashboardInternalKeySchema = z.enum(WIDGET_INTERNAL_KEYS)

export const WIDGET_ACCENTS = ['cyan', 'blue', 'teal', 'success', 'warning', 'danger'] as const
export const dashboardWidgetAccentSchema = z.enum(WIDGET_ACCENTS)

const uuidRegex =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

const deviceIdSchema = z
  .string()
  .trim()
  .regex(uuidRegex, 'Appareil invalide.')

const metricKeySchema = z
  .string()
  .trim()
  .regex(/^[a-z][a-z0-9_]{0,39}$/, 'Clé de métrique invalide.')

const commandKeySchema = z
  .string()
  .trim()
  .regex(/^[a-z][a-z0-9_-]{0,39}$/, 'Clé de commande invalide.')

/**
 * Une image de widget ne peut venir que du Web en http(s), sans identifiants.
 * Aucun schéma `javascript:`, `file:` ou `data:` n'est accepté : le rendu ne
 * peut donc jamais exécuter de code ni lire un fichier local arbitraire.
 */
export const widgetImageUrlSchema = z
  .string()
  .trim()
  .max(500, 'URL d’image trop longue (500 caractères maximum).')
  .refine((value) => {
    try {
      const url = new URL(value)
      return (
        (url.protocol === 'http:' || url.protocol === 'https:') &&
        Boolean(url.hostname) &&
        !url.username &&
        !url.password
      )
    } catch {
      return false
    }
  }, 'Image invalide : utilise une URL http(s) sans identifiants.')

export const dashboardWidgetConfigSchema = z
  .object({
    title: z.string().trim().max(80, 'Titre trop long (80 caractères maximum).').optional(),
    source: z.enum(['device', 'internal']).optional(),
    deviceId: deviceIdSchema.optional(),
    metricKey: metricKeySchema.optional(),
    internalKey: dashboardInternalKeySchema.optional(),
    precision: z.number().int().min(0).max(4).optional(),
    unit: z.string().trim().max(12, 'Unité trop longue (12 caractères maximum).').optional(),
    min: z.number().finite().optional(),
    max: z.number().finite().optional(),
    warning: z.number().finite().optional(),
    danger: z.number().finite().optional(),
    direction: z.enum(['above', 'below']).optional(),
    accent: dashboardWidgetAccentSchema.optional(),
    variant: z.enum(['default', 'compact']).optional(),
    metrics: z.array(metricKeySchema).max(8, '8 métriques maximum par tableau.').optional(),
    command: commandKeySchema.optional(),
    commandValue: z
      .union([z.string().max(120), z.number().finite(), z.boolean()])
      .optional(),
    confirm: z.boolean().optional(),
    wledTargetType: z.enum(['strip', 'group']).optional(),
    goveeId: z.string().regex(/^[A-F0-9]{12}$/).optional(),
    usbDeviceId: z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,47}$/).optional(),
    usbMetricId: z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,47}$/).optional(),
    wledTargetId: z.string().trim().min(1).max(80).optional(),
    imageUrl: widgetImageUrlSchema.optional(),
    caption: z.string().trim().max(120, 'Légende trop longue (120 caractères maximum).').optional()
  })
  .strict()

const METRIC_REQUIRED = 'Choisis une métrique.'
const DEVICE_REQUIRED = 'Choisis un appareil.'

/**
 * Validation métier par type de widget. Les messages sont destinés à
 * l'utilisateur et remontent tels quels dans l'éditeur et via IPC.
 */
export function validateWidgetConfig(
  type: DashboardWidgetType,
  config: DashboardWidgetConfig
): string[] {
  const issues: string[] = []

  if (config.min !== undefined && config.max !== undefined && config.min >= config.max) {
    issues.push('Le minimum de la jauge doit être inférieur à son maximum.')
  }

  if (
    config.warning !== undefined &&
    config.danger !== undefined &&
    config.direction === 'below'
  ) {
    if (config.warning <= config.danger) {
      issues.push('Pour un seuil « en dessous », l’avertissement doit être supérieur au danger.')
    }
  }

  if (
    config.warning !== undefined &&
    config.danger !== undefined &&
    config.direction !== 'below'
  ) {
    if (config.warning >= config.danger) {
      issues.push('L’avertissement doit être inférieur au seuil de danger.')
    }
  }

  switch (type) {
    case 'metric':
    case 'gauge':
    case 'indicator': {
      if ((config.source ?? 'device') === 'internal') {
        if (!config.internalKey) issues.push('Choisis une valeur interne.')
      } else {
        if (!config.deviceId) issues.push(DEVICE_REQUIRED)
        if (!config.metricKey) issues.push(METRIC_REQUIRED)
      }
      break
    }
    case 'telemetry-chart': {
      if (!config.deviceId) issues.push(DEVICE_REQUIRED)
      if (!config.metricKey) issues.push(METRIC_REQUIRED)
      break
    }
    case 'table': {
      if (!config.deviceId) issues.push(DEVICE_REQUIRED)
      break
    }
    case 'image': {
      if (!config.imageUrl) issues.push('Renseigne l’URL d’une image http(s).')
      break
    }
    case 'command': {
      if (!config.deviceId) issues.push(DEVICE_REQUIRED)
      if (!config.command) issues.push('Choisis une commande.')
      break
    }
    case 'govee-control':
      if(!config.goveeId)issues.push('Choisis un bandeau Govee mémorisé.')
      break
    case 'usb-metric':
      if (!config.usbDeviceId || !config.usbMetricId) issues.push('Choisis une mesure USB.')
      break
    case 'wled-control': {
      if (!config.wledTargetType || !config.wledTargetId) {
        issues.push('Choisis un bandeau WLED ou un groupe.')
      }
      break
    }
    case 'device-status':
    case 'stat-devices':
    case 'stat-mqtt':
      break
  }

  return issues
}

/**
 * Schéma d'un widget complet, avec validation métier ciblée sur son type.
 */
export function createWidgetLayoutItemSchema(type: DashboardWidgetType) {
  return z
    .object({
      i: z.string().min(1).max(80),
      x: z.number().int().min(0).max(100),
      y: z.number().int().min(0).max(10000),
      w: z.number().int().min(1).max(12),
      h: z.number().int().min(1).max(40),
      minW: z.number().int().min(1).max(12).optional(),
      minH: z.number().int().min(1).max(40).optional(),
      maxW: z.number().int().min(1).max(12).optional(),
      maxH: z.number().int().min(1).max(40).optional(),
      type: z.literal(type),
      config: dashboardWidgetConfigSchema.default({})
    })
    .strict()
    .superRefine((item, context) => {
      for (const message of validateWidgetConfig(item.type, item.config)) {
        context.addIssue({ code: 'custom', path: ['config'], message })
      }
    })
}

export const dashboardLayoutItemSchema = z
  .object({
    i: z.string().min(1).max(80),
    x: z.number().int().min(0).max(100),
    y: z.number().int().min(0).max(10000),
    w: z.number().int().min(1).max(12),
    h: z.number().int().min(1).max(40),
    minW: z.number().int().min(1).max(12).optional(),
    minH: z.number().int().min(1).max(40).optional(),
    maxW: z.number().int().min(1).max(12).optional(),
    maxH: z.number().int().min(1).max(40).optional(),
    type: dashboardWidgetTypeSchema,
    config: dashboardWidgetConfigSchema.default({})
  })
  .strict()
  .superRefine((item, context) => {
    for (const message of validateWidgetConfig(item.type, item.config)) {
      context.addIssue({ code: 'custom', path: ['config'], message })
    }
  })

export const dashboardLayoutSchema = z
  .array(dashboardLayoutItemSchema)
  .max(100)
  .superRefine((items, context) => {
    const seen = new Set<string>()
    items.forEach((item, index) => {
      if (seen.has(item.i)) {
        context.addIssue({
          code: 'custom',
          path: [index, 'i'],
          message: 'Identifiant de widget en double.'
        })
      }
      seen.add(item.i)
    })
  })

export const dashboardCreateSchema = z
  .object({
    name: z.string().trim().min(1).max(80),
    projectId: z.string().trim().min(1).nullable().default(null),
    isDefault: z.boolean().default(false),
    layout: dashboardLayoutSchema.default([])
  })
  .strict()

export const dashboardUpdateSchema = z
  .object({
    name: z.string().trim().min(1).max(80).optional(),
    projectId: z.string().trim().min(1).nullable().optional(),
    isDefault: z.boolean().optional(),
    layout: dashboardLayoutSchema.optional()
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, { message: 'Aucune modification.' })

export type DashboardWidgetType = z.infer<typeof dashboardWidgetTypeSchema>
export type DashboardWidgetConfig = z.infer<typeof dashboardWidgetConfigSchema>
export type WidgetInternalKey = z.infer<typeof dashboardInternalKeySchema>
export type WidgetAccent = z.infer<typeof dashboardWidgetAccentSchema>
export type DashboardCreateInput = z.infer<typeof dashboardCreateSchema>
export type DashboardUpdateInput = z.infer<typeof dashboardUpdateSchema>
export type DashboardLayoutItemInput = z.infer<typeof dashboardLayoutItemSchema>
