import { z } from 'zod'

const key = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,47}$/)
const label = z.string().trim().min(1).max(64)
const scalar = z.union([z.number(), z.boolean(), z.string().max(128), z.null()])
const metric = z.object({ id: key, label, unit: z.string().max(16).default('') })
const command = z.object({ id: key, label })
export const deviceManifest = z.object({
  type: z.literal('manifest'),
  schema: z.literal(1),
  id: key,
  name: label,
  projectType: key,
  firmware: label,
  sensors: z.array(label).max(16).default([]),
  capabilities: z.array(key).max(24).default([]),
  metrics: z.array(metric).max(24).default([]),
  commands: z.array(command).max(24).default([]),
  settings: z.array(command.extend({ kind: z.enum(['number', 'boolean', 'text']) })).max(16).default([]),
  widgets: z.array(z.object({ metric: key, kind: z.literal('value') })).max(24).default([])
}).refine((value) =>
  [value.metrics, value.commands, value.settings].every(
    (items) => new Set(items.map((item) => item.id)).size === items.length
  ) && value.widgets.every((widget) => value.metrics.some((metric) => metric.id === widget.metric)),
  'Identifiants dupliqués ou référence de widget inconnue'
)

export const deviceValues = z.object({
  type: z.literal('telemetry'),
  values: z.record(key, scalar)
}).refine((value) => Object.keys(value.values).length <= 24)

export const deviceOperation = z.discriminatedUnion('type', [
  z.object({ type: z.literal('command'), id: key }),
  z.object({ type: z.literal('setting'), id: key, value: scalar })
])
export type DeviceManifest = z.infer<typeof deviceManifest>
