import { z } from 'zod'

export const PROJECT_ICON_KEYS = [
  'cpu',
  'cloud-sun',
  'droplets',
  'zap',
  'gauge',
  'sun',
  'thermometer',
  'radio',
  'lightbulb',
  'leaf'
] as const

export const projectIconSchema = z.enum(PROJECT_ICON_KEYS)

export const PROJECT_PAGE_KINDS = ['weather-station', 'macropad', 'generic'] as const

export const metricDefinitionSchema = z
  .object({
    key: z
      .string()
      .trim()
      .regex(/^[a-z][a-z0-9_]{0,39}$/, 'Cl? de m?trique invalide.'),
    label: z.string().trim().min(1).max(60),
    unit: z.string().trim().max(12).nullable(),
    precision: z.number().int().min(0).max(4)
  })
  .strict()

export const commandDefinitionSchema = z
  .object({
    key: z
      .string()
      .trim()
      .regex(/^[a-z][a-z0-9_-]{0,39}$/, 'Cl? de commande invalide.'),
    label: z.string().trim().min(1).max(60),
    kind: z.enum(['action', 'boolean', 'number']),
    unit: z.string().trim().max(12).optional()
  })
  .strict()

export const SETTING_KINDS = ['number', 'boolean', 'string'] as const

export const settingDefinitionSchema = z
  .object({
    key: z
      .string()
      .trim()
      .regex(/^[a-z][a-z0-9_]{0,39}$/, 'Cl? de r?glage invalide.'),
    label: z.string().trim().min(1).max(60),
    kind: z.enum(SETTING_KINDS),
    unit: z.string().trim().max(12).optional(),
    min: z.number().finite().optional(),
    max: z.number().finite().optional(),
    step: z.number().finite().positive().optional(),
    default: z.union([z.string().max(120), z.number().finite(), z.boolean()]).optional(),
    placeholder: z.string().trim().max(120).optional()
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.min !== undefined && value.max !== undefined && value.min > value.max) {
      ctx.addIssue({ code: 'custom', message: 'Le minimum doit ?tre inf?rieur ou ?gal au maximum.' })
    }
    if (value.default !== undefined) {
      if (value.kind === 'number' && typeof value.default !== 'number') {
        ctx.addIssue({ code: 'custom', message: 'La valeur par d?faut doit ?tre un nombre.' })
      }
      if (value.kind === 'boolean' && typeof value.default !== 'boolean') {
        ctx.addIssue({ code: 'custom', message: 'La valeur par d?faut doit ?tre un bool?en.' })
      }
      if (value.kind === 'string' && typeof value.default !== 'string') {
        ctx.addIssue({ code: 'custom', message: 'La valeur par d?faut doit ?tre un texte.' })
      }
    }
  })

export const topicPatternSchema = z
  .object({
    key: z
      .string()
      .trim()
      .regex(/^[a-z][a-z0-9_]{0,39}$/, 'Cl? de topic invalide.'),
    label: z.string().trim().min(1).max(60),
    suffix: z
      .string()
      .trim()
      .regex(/^[a-z0-9][a-z0-9/_-]{0,79}$/, 'Suffixe de topic invalide.'),
    direction: z.enum(['publish', 'subscribe']).default('subscribe')
  })
  .strict()

const projectTypeBaseObject = z.object({
  id: z
    .string()
    .trim()
    .regex(/^[a-z][a-z0-9-]{1,49}$/, 'Identifiant de type invalide.'),
  version: z.number().int().positive(),
  name: z.string().trim().min(1).max(60),
  description: z.string().trim().max(300),
  icon: projectIconSchema,
  category: z.string().trim().min(1).max(40),
  page: z.enum(PROJECT_PAGE_KINDS),
  metrics: z.array(metricDefinitionSchema).max(50).default([]),
  commands: z.array(commandDefinitionSchema).max(50).default([]),
  settings: z.array(settingDefinitionSchema).max(50).default([]),
  topics: z.array(topicPatternSchema).max(30).default([]),
  widgets: z.array(z.string().trim().min(1).max(60)).max(40).default([])
})

function uniqueKeysRefine(value: { metrics: {key:string}[]; commands:{key:string}[]; settings:{key:string}[]; topics:{key:string}[] }, ctx: z.RefinementCtx): void {
  const checkUnique = (items: { key: string }[], label: string) => {
    const seen = new Set<string>()
    for (const item of items) {
      if (seen.has(item.key)) {
        ctx.addIssue({ code: 'custom', message: `Cl? "${item.key}" dupliqu?e dans ${label}.` })
      }
      seen.add(item.key)
    }
  }
  checkUnique(value.metrics, 'les m?triques')
  checkUnique(value.commands, 'les commandes')
  checkUnique(value.settings, 'les r?glages')
  checkUnique(value.topics, 'les topics')
}

export const projectTypeDefinitionSchema = projectTypeBaseObject.strict().superRefine(uniqueKeysRefine)

// Types personnalis?s : page g?n?rique pilot?e par le sch?ma.
export const projectTypeCreateSchema = projectTypeBaseObject
  .extend({ page: z.literal('generic').default('generic') })
  .strict()
  .superRefine(uniqueKeysRefine)

export type ProjectIcon = z.infer<typeof projectIconSchema>
export type ProjectPageKind = z.infer<typeof projectTypeDefinitionSchema>['page']
export type MetricDefinition = z.infer<typeof metricDefinitionSchema>
export type CommandDefinition = z.infer<typeof commandDefinitionSchema>
export type SettingDefinition = z.infer<typeof settingDefinitionSchema>
export type TopicPattern = z.infer<typeof topicPatternSchema>
export type ProjectTypeDefinition = z.infer<typeof projectTypeDefinitionSchema>
export type ProjectTypeInput = z.infer<typeof projectTypeCreateSchema>
