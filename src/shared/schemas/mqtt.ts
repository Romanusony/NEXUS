import { z } from 'zod'
import { commandDefinitionSchema, metricDefinitionSchema } from './project-type'

export const deviceCapabilitiesSchema = z.object({
  metrics: z.array(metricDefinitionSchema).max(50).optional(),
  commands: z.array(commandDefinitionSchema).max(50).optional(),
  widgets: z.array(z.string().trim().min(1).max(60)).max(40).optional()
}).strict()

function isPrivateHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '')
  if (host === 'localhost' || host === '::1' || host.endsWith('.local')) return true
  const octets = host.split('.').map(Number)
  if (
    octets.length !== 4 ||
    octets.some((part) => !Number.isInteger(part) || part < 0 || part > 255)
  ) {
    return false
  }
  return (
    octets[0] === 10 ||
    octets[0] === 127 ||
    (octets[0] === 192 && octets[1] === 168) ||
    (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31) ||
    (octets[0] === 169 && octets[1] === 254)
  )
}

export const mqttConnectionSchema = z
  .object({
    brokerUrl: z
      .string()
      .trim()
      .url()
      .refine((value) => {
        try {
          const url = new URL(value)
          return (
            ['mqtt:', 'mqtts:'].includes(url.protocol) &&
            isPrivateHost(url.hostname) &&
            !url.username &&
            !url.password &&
            !url.pathname.slice(1) &&
            !url.search &&
            !url.hash
          )
        } catch {
          return false
        }
      }, 'Utilise une adresse MQTT locale (localhost, adresse privée ou nom .local).'),
    username: z.string().trim().min(1).max(128),
    password: z.string().min(1).max(256)
  })
  .strict()

export const mqttCommandSchema = z
  .object({
    deviceId: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/),
    command: z
      .string()
      .trim()
      .regex(/^[a-z][a-z0-9_-]{0,39}$/),
    args: z.record(z.string(), z.unknown()).default({})
  })
  .strict()

export const mqttDeviceConfigSchema = z
  .object({
    deviceId: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/),
    settings: z
      .record(
        z.string().regex(/^[a-z][a-z0-9_]{0,39}$/),
        z.union([z.string().max(120), z.number().finite(), z.boolean()])
      )
      .refine((value) => Object.keys(value).length <= 50)
  })
  .strict()

export const mqttDeviceConfigIdSchema = z.object({ deviceId: z.string().uuid() }).strict()

function safePhotoName(value: string): boolean {
  return value.length > 0 && value.length <= 120 && !value.includes('..') && !value.includes('/') && !value.includes('\\') &&
    [...value].every((character) => character.charCodeAt(0) >= 32 && character.charCodeAt(0) !== 127)
}

export const devicePhotoQuerySchema = z.object({ deviceId: z.string().uuid() }).strict()
export const devicePhotoFileSchema = z.object({
  deviceId: z.string().uuid(),
  name: z.string().refine(safePhotoName, 'Nom de photo invalide.')
}).strict()
export const devicePhotoUploadSchema = z.object({
  deviceId: z.string().uuid(),
  jpegBase64: z.string().min(1).max(2_100_000)
}).strict()

export const telemetryHistoryQuerySchema = z
  .object({ deviceId: z.string().uuid(), hours: z.union([z.literal(6), z.literal(24), z.literal(168)]) })
  .strict()

export type MqttConnectionInput = z.infer<typeof mqttConnectionSchema>
export type MqttCommandInput = z.infer<typeof mqttCommandSchema>

export const mqttPayloadSchemas = {
  telemetry: z
    .object({
      schema: z.literal(1),
      ts: z.number().finite().optional(),
      seq: z.number().int().nonnegative().optional(),
      values: z
        .record(z.string().regex(/^[a-z][a-z0-9_]{0,39}$/), z.number().finite())
        .refine((v) => Object.keys(v).length <= 50),
      meta: z
        .record(z.string(), z.union([z.string().max(120), z.number().finite(), z.boolean()]))
        .optional()
    })
    .passthrough(),
  state: z
    .object({
      schema: z.literal(1),
      online: z.boolean(),
      ip: z.string().max(45).optional(),
      mac: z.string().max(17).optional(),
      model: z.string().max(80).optional(),
      fw: z.string().max(80).optional(),
      rssi: z.number().finite().optional(),
      uptime: z.number().finite().nonnegative().optional(),
      reason: z.string().max(80).optional(),
      ts: z.number().finite().optional(),
      capabilities: deviceCapabilitiesSchema.optional()
    })
    .passthrough(),
  event: z
    .object({
      schema: z.literal(1),
      ts: z.number().finite().optional(),
      type: z.enum(['button', 'alert', 'boot', 'config_applied', 'error', 'custom']),
      key: z.string().max(80).optional(),
      action: z.string().max(80).optional(),
      data: z.record(z.string(), z.unknown()).optional()
    })
    .passthrough(),
  ack: z
    .object({
      schema: z.literal(1),
      id: z.string().uuid(),
      ok: z.boolean(),
      result: z.record(z.string(), z.unknown()).nullable().optional(),
      error: z.string().max(500).nullable().optional(),
      ts: z.number().finite().optional()
    })
    .passthrough(),
  configState: z
    .object({
      schema: z.literal(1),
      revision: z.number().int().nonnegative(),
      settings: z.record(z.string(), z.unknown()),
      applied: z.boolean(),
      ts: z.number().finite().optional()
    })
    .passthrough()
} as const
