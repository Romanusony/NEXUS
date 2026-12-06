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
      .regex(/^[a-z][a-z0-9_]{0,39}$/, 'Clé de métrique invalide.'),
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
      .regex(/^[a-z][a-z0-9_-]{0,39}$/, 'Clé de commande invalide.'),
    label: z.string().trim().min(1).max(60),
    kind: z.enum(['action', 'boolean', 'number']),
    unit: z.string().trim().max(12).optional()
  })
  .strict()

export const projectTypeDefinitionSchema = z
  .object({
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
    metrics: z.array(metricDefinitionSchema).max(50),
    commands: z.array(commandDefinitionSchema).max(50),
    widgets: z.array(z.string().trim().min(1).max(60)).max(40)
  })
  .strict()

export type ProjectIcon = z.infer<typeof projectIconSchema>
export type ProjectPageKind = z.infer<typeof projectTypeDefinitionSchema>['page']
export type MetricDefinition = z.infer<typeof metricDefinitionSchema>
export type CommandDefinition = z.infer<typeof commandDefinitionSchema>
export type ProjectTypeDefinition = z.infer<typeof projectTypeDefinitionSchema>
