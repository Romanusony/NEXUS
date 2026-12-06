import { z } from 'zod'
import { projectIconSchema } from './project-type'

function isIpv4(value: string): boolean {
  const parts = value.split('.')
  if (parts.length !== 4) {
    return false
  }
  return parts.every((part) => {
    if (!/^\d{1,3}$/.test(part)) {
      return false
    }
    const number = Number(part)
    return number >= 0 && number <= 255
  })
}

function isMacAddress(value: string): boolean {
  return /^([0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2}$/.test(value) || /^[0-9A-Fa-f]{12}$/.test(value)
}

const nameSchema = z
  .string()
  .trim()
  .min(1, 'Le nom est requis.')
  .max(80, 'Le nom ne doit pas dépasser 80 caractères.')

const projectDescriptionSchema = z
  .string()
  .trim()
  .max(500, 'La description ne doit pas dépasser 500 caractères.')

export const projectCreateSchema = z
  .object({
    name: nameSchema,
    typeId: z
      .string()
      .trim()
      .min(1, 'Le type de projet est requis.')
      .max(60, 'Type de projet invalide.'),
    description: projectDescriptionSchema.default(''),
    icon: projectIconSchema
  })
  .strict()

export const projectUpdateSchema = z
  .object({
    name: nameSchema,
    description: projectDescriptionSchema,
    icon: projectIconSchema
  })
  .partial()
  .strict()

export const mqttClientIdSchema = z
  .string()
  .trim()
  .regex(
    /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/,
    'Identifiant MQTT invalide : lettres, chiffres, tirets et underscores uniquement (64 caractères max).'
  )

const ipSchema = z
  .string()
  .trim()
  .max(45)
  .refine((value) => value === '' || isIpv4(value), 'Adresse IPv4 invalide (ex. 192.168.1.50).')

const macSchema = z
  .string()
  .trim()
  .max(17)
  .refine(
    (value) => value === '' || isMacAddress(value),
    'Adresse MAC invalide (ex. A4:CF:12:34:56:78).'
  )

const modelSchema = z.string().trim().max(80, 'Le modèle ne doit pas dépasser 80 caractères.')
const firmwareSchema = z
  .string()
  .trim()
  .max(80, 'La version du firmware ne doit pas dépasser 80 caractères.')

export const deviceTransportSchema = z.enum(['mqtt', 'serial'])

export const serialBaudSchema = z.union([
  z.literal(9600),
  z.literal(19200),
  z.literal(38400),
  z.literal(57600),
  z.literal(115200),
  z.literal(230400),
  z.literal(460800),
  z.literal(921600)
])

export const deviceCreateSchema = z
  .object({
    name: nameSchema,
    projectId: z.string().trim().min(1).nullable().default(null),
    transport: deviceTransportSchema.default('mqtt'),
    mqttClientId: mqttClientIdSchema,
    serialPort: z.string().trim().max(120).default(''),
    serialBaud: serialBaudSchema.default(115200),
    ip: ipSchema.default(''),
    mac: macSchema.default(''),
    model: modelSchema.default(''),
    firmware: firmwareSchema.default('')
  })
  .strict()

export const deviceUpdateSchema = z
  .object({
    name: nameSchema,
    projectId: z.string().trim().min(1).nullable(),
    transport: deviceTransportSchema,
    mqttClientId: mqttClientIdSchema,
    serialPort: z.string().trim().max(120),
    serialBaud: serialBaudSchema,
    ip: ipSchema,
    mac: macSchema,
    model: modelSchema,
    firmware: firmwareSchema
  })
  .partial()
  .strict()

export const projectIdSchema = z.object({ id: z.string().min(1) }).strict()

export const projectUpdateEnvelopeSchema = z
  .object({ id: z.string().min(1), patch: projectUpdateSchema })
  .strict()

export const deviceIdSchema = z.object({ id: z.string().min(1) }).strict()

export const deviceUpdateEnvelopeSchema = z
  .object({ id: z.string().min(1), patch: deviceUpdateSchema })
  .strict()

const importedDeviceSchema = z
  .object({
    name: nameSchema,
    mqttClientId: mqttClientIdSchema,
    ip: ipSchema,
    mac: macSchema,
    model: modelSchema,
    firmware: firmwareSchema
  })
  .strict()

export const projectExportSchema = z
  .object({
    format: z.literal('nexus-project'),
    version: z.literal(1),
    exportedAt: z.number().int().nonnegative(),
    project: z
      .object({
        name: nameSchema,
        typeId: z.string().trim().min(1).max(60),
        description: projectDescriptionSchema,
        icon: projectIconSchema,
        config: z.record(z.string(), z.unknown())
      })
      .strict(),
    devices: z.array(importedDeviceSchema).max(200)
  })
  .strict()

export type ProjectCreateInput = z.infer<typeof projectCreateSchema>
export type ProjectUpdateInput = z.infer<typeof projectUpdateSchema>
export type DeviceCreateInput = z.infer<typeof deviceCreateSchema>
export type DeviceUpdateInput = z.infer<typeof deviceUpdateSchema>
export type ProjectExportBundle = z.infer<typeof projectExportSchema>
