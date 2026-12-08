import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { NexusDatabase } from '../src/main/db/database'
import { ProjectRepository } from '../src/main/repositories/project-repository'
import { ProjectTypeRepository } from '../src/main/repositories/project-type-repository'
import { projectTypeCreateSchema, projectTypeDefinitionSchema } from '../src/shared/schemas/project-type'

const customType = {
  id: 'capteur-luminosite',
  version: 1,
  name: 'Capteur de luminosit?',
  description: 'Mesure la lumi?re ambiante.',
  icon: 'sun' as const,
  category: 'Environnement',
  page: 'generic' as const,
  metrics: [
    { key: 'luminosity', label: 'Luminosit?', unit: 'lx', precision: 0 },
    { key: 'battery', label: 'Batterie', unit: '%', precision: 0 }
  ],
  commands: [
    { key: 'restart', label: 'Red?marrer', kind: 'action' as const },
    { key: 'set_threshold', label: 'Seuil', kind: 'number' as const, unit: 'lx' }
  ],
  settings: [
    { key: 'report_interval_s', label: 'Intervalle', kind: 'number' as const, unit: 's', min: 1, max: 3600, step: 1, default: 60 },
    { key: 'auto_mode', label: 'Mode auto', kind: 'boolean' as const, default: true },
    { key: 'location', label: 'Emplacement', kind: 'string' as const, default: 'salon' }
  ],
  topics: [
    { key: 'telemetry', label: 'T?l?m?trie', suffix: 'telemetry', direction: 'subscribe' as const },
    { key: 'command', label: 'Commande', suffix: 'command', direction: 'publish' as const }
  ],
  widgets: ['metric', 'gauge', 'telemetry-chart']
}

function makeDb() {
  const db = new NexusDatabase(':memory:')
  const types = new ProjectTypeRepository(db)
  types.seedBuiltins()
  const projects = new ProjectRepository(db)
  return { db, types, projects }
}

describe('phase 8 - types personnalis?s (repo + validation)', () => {
  it('cr?e, lit, met ? jour et supprime un type personnalis? complet', () => {
    const { db, types } = makeDb()
    try {
      const created = types.create(projectTypeCreateSchema.parse(customType))
      expect(created.id).toBe('capteur-luminosite')
      expect(types.exists(created.id)).toBe(true)
      expect(types.isBuiltin(created.id)).toBe(false)
      expect(types.get(created.id)?.settings).toHaveLength(3)

      const updated = types.update(created.id, { ...created, name: 'Capteur lumi?re v2', version: 2 })
      expect(updated?.name).toBe('Capteur lumi?re v2')
      expect(updated?.version).toBe(2)

      expect(types.delete(created.id)).toBe(true)
      expect(types.exists(created.id)).toBe(false)
    } finally {
      db.close()
    }
  })

  it('prot?ge les types int?gr?s (non modifiables / non supprimables via repo) mais pr?sents', () => {
    const { db, types } = makeDb()
    try {
      const builtin = types.get('weather-station')
      expect(builtin).toBeDefined()
      expect(types.isBuiltin('weather-station')).toBe(true)
      expect(types.update('weather-station', { ...builtin!, name: 'Hack' })).toBeNull()
      expect(types.delete('weather-station')).toBe(false)
      expect(types.get('weather-station')?.name).toBe(builtin!.name)
    } finally {
      db.close()
    }
  })

  it('un type personnalis? peut ?tre dupliqu? (nouvel id) puis utilis? par un projet', () => {
    const { db, types, projects } = makeDb()
    try {
      const source = types.get('weather-station')!
      const copy = projectTypeCreateSchema.parse({ ...source, id: 'weather-station-copie', name: 'Station m?t?o (copie)', page: 'generic', version: 1 })
      const created = types.create(copy)
      expect(created.id).toBe('weather-station-copie')
      expect(types.isBuiltin(created.id)).toBe(false)

      const project = projects.create({ typeId: created.id, name: 'Mon projet', description: '', icon: 'cpu', config: {} })
      expect(project.typeId).toBe('weather-station-copie')
      expect(projects.countByType(created.id)).toBe(1)

      // used by project -> repo delete would remove row if called, but service guards this; repo still reports usage
      expect(projects.countByType(created.id)).toBe(1)
    } finally {
      db.close()
    }
  })

  it('refuse les d?finitions invalides (cl? dupliqu?e, d?faut du mauvais type, bornes min/max)', () => {
    expect(projectTypeCreateSchema.safeParse({
      ...customType,
      metrics: [
        { key: 'temp', label: 'A', unit: 'C', precision: 1 },
        { key: 'temp', label: 'B', unit: 'C', precision: 1 }
      ]
    }).success).toBe(false)

    expect(projectTypeCreateSchema.safeParse({
      ...customType,
      id: 'bad-default',
      settings: [{ key: 'interval', label: 'Intervalle', kind: 'number', default: 'rapide' }]
    }).success).toBe(false)

    expect(projectTypeCreateSchema.safeParse({
      ...customType,
      id: 'bad-bounds',
      settings: [{ key: 'interval', label: 'Intervalle', kind: 'number', min: 10, max: 1, default: 5 }]
    }).success).toBe(false)

    expect(projectTypeCreateSchema.safeParse({
      ...customType,
      id: 'bad-page',
      page: 'weather-station'
    }).success).toBe(false)
  })

  it('valide le contrat de bundle export/import (format versionn?)', () => {
    const bundleSchema = z.object({
      format: z.literal('nexus-project-type'),
      version: z.literal(1),
      exportedAt: z.number().int().nonnegative(),
      type: projectTypeDefinitionSchema
    }).strict()

    const ok = bundleSchema.safeParse({
      format: 'nexus-project-type',
      version: 1,
      exportedAt: Date.now(),
      type: projectTypeCreateSchema.parse(customType)
    })
    expect(ok.success).toBe(true)

    const bad = bundleSchema.safeParse({
      format: 'nexus-project-type',
      version: 1,
      exportedAt: Date.now(),
      type: { id: 'x' }
    })
    expect(bad.success).toBe(false)
  })

  it('accepte un type personnalis? complet (m?triques, commandes, r?glages, topics, widgets)', () => {
    const parsed = projectTypeCreateSchema.safeParse(customType)
    expect(parsed.success).toBe(true)
    if (parsed.success) {
      expect(parsed.data.page).toBe('generic')
      expect(parsed.data.metrics).toHaveLength(2)
      expect(parsed.data.commands).toHaveLength(2)
      expect(parsed.data.settings).toHaveLength(3)
      expect(parsed.data.topics).toHaveLength(2)
      expect(parsed.data.widgets).toContain('gauge')
    }
  })
})
