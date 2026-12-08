import { describe, expect, it } from 'vitest'
import { BUILTIN_PROJECT_TYPES } from '../src/shared/project-types/catalog'
import {
  deviceCreateSchema,
  deviceUpdateSchema,
  projectCreateSchema,
  projectExportSchema,
  projectUpdateSchema
} from '../src/shared/schemas/project'
import { projectTypeDefinitionSchema, projectTypeCreateSchema } from '../src/shared/schemas/project-type'

describe('catalogue de types de projets', () => {
  it('contient uniquement des définitions valides', () => {
    for (const definition of BUILTIN_PROJECT_TYPES) {
      expect(projectTypeDefinitionSchema.safeParse(definition).success).toBe(true)
    }
  })

  it('utilise des identifiants uniques', () => {
    const ids = BUILTIN_PROJECT_TYPES.map((type) => type.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('fournit le type station météo attendu', () => {
    const weather = BUILTIN_PROJECT_TYPES.find((type) => type.id === 'weather-station')
    expect(weather).toBeDefined()
    expect(weather?.metrics.map((metric) => metric.key)).toContain('temperature')
    expect(weather?.page).toBe('weather-station')
  })
})

describe('schémas de projets', () => {
  it('accepte un projet valide', () => {
    const parsed = projectCreateSchema.parse({
      name: 'Station météo du salon',
      typeId: 'weather-station',
      description: 'Capteur intérieur',
      icon: 'cloud-sun'
    })
    expect(parsed.name).toBe('Station météo du salon')
  })

  it('rejette un nom vide', () => {
    expect(
      projectCreateSchema.safeParse({
        name: '   ',
        typeId: 'weather-station',
        icon: 'cpu'
      }).success
    ).toBe(false)
  })

  it('rejette une icône inconnue', () => {
    expect(
      projectCreateSchema.safeParse({
        name: 'Test',
        typeId: 'weather-station',
        icon: 'rocket'
      }).success
    ).toBe(false)
  })

  it('accepte une mise à jour partielle', () => {
    expect(projectUpdateSchema.parse({ name: 'Nouveau nom' })).toEqual({ name: 'Nouveau nom' })
  })
})

describe('schémas d’appareils', () => {
  const base = {
    name: 'ESP32 salon',
    projectId: null,
    mqttClientId: 'esp32-salon-01'
  }

  it('accepte un appareil minimal', () => {
    const parsed = deviceCreateSchema.parse(base)
    expect(parsed.ip).toBe('')
    expect(parsed.mac).toBe('')
    expect(parsed.model).toBe('')
    expect(parsed.firmware).toBe('')
  })

  it('rejette un identifiant MQTT invalide', () => {
    expect(deviceCreateSchema.safeParse({ ...base, mqttClientId: 'esp32 salon' }).success).toBe(
      false
    )
    expect(deviceCreateSchema.safeParse({ ...base, mqttClientId: '-esp32' }).success).toBe(false)
  })

  it('rejette une adresse IPv4 invalide', () => {
    expect(deviceCreateSchema.safeParse({ ...base, ip: '192.168.1.300' }).success).toBe(false)
    expect(deviceCreateSchema.safeParse({ ...base, ip: 'maison' }).success).toBe(false)
  })

  it('accepte les adresses MAC usuelles', () => {
    expect(deviceCreateSchema.safeParse({ ...base, mac: 'A4:CF:12:34:56:78' }).success).toBe(true)
    expect(deviceCreateSchema.safeParse({ ...base, mac: 'a4cf12345678' }).success).toBe(true)
  })

  it('accepte une mise à jour partielle', () => {
    expect(deviceUpdateSchema.parse({ name: 'ESP32 cuisine' })).toEqual({ name: 'ESP32 cuisine' })
  })
})

describe('bundle d’export', () => {
  it('valide un export complet', () => {
    const parsed = projectExportSchema.parse({
      format: 'nexus-project',
      version: 1,
      exportedAt: Date.now(),
      project: {
        name: 'Station météo',
        typeId: 'weather-station',
        description: '',
        icon: 'cloud-sun',
        config: {}
      },
      devices: [
        {
          name: 'ESP32 salon',
          mqttClientId: 'esp32-salon-01',
          ip: '192.168.1.50',
          mac: '',
          model: 'ESP32-WROOM-32',
          firmware: '1.0.0'
        }
      ]
    })

    expect(parsed.devices).toHaveLength(1)
  })

  it('refuse un format inconnu', () => {
    expect(
      projectExportSchema.safeParse({
        format: 'autre',
        version: 1,
        exportedAt: 0,
        project: {},
        devices: []
      }).success
    ).toBe(false)
  })
})


describe('phase 8 - types de projets personnalis?s', () => {
  it('accepte un type personnalis? complet (m?triques, commandes, r?glages, topics, widgets)', () => {
    const parsed = projectTypeCreateSchema.parse({
      id: 'capteur-luminosite',
      version: 1,
      name: 'Capteur de luminosit?',
      description: 'Mesure la lumi?re ambiante.',
      icon: 'sun',
      category: 'Environnement',
      page: 'generic',
      metrics: [
        { key: 'luminosity', label: 'Luminosit?', unit: 'lx', precision: 0 },
        { key: 'battery', label: 'Batterie', unit: '%', precision: 0 }
      ],
      commands: [
        { key: 'restart', label: 'Red?marrer', kind: 'action' },
        { key: 'set_threshold', label: 'Seuil', kind: 'number', unit: 'lx' }
      ],
      settings: [
        { key: 'report_interval_s', label: 'Intervalle', kind: 'number', unit: 's', min: 1, max: 3600, step: 1, default: 60 },
        { key: 'auto_mode', label: 'Mode auto', kind: 'boolean', default: true },
        { key: 'location', label: 'Emplacement', kind: 'string', default: 'salon' }
      ],
      topics: [
        { key: 'telemetry', label: 'T?l?m?trie', suffix: 'telemetry', direction: 'subscribe' },
        { key: 'command', label: 'Commande', suffix: 'command', direction: 'publish' }
      ],
      widgets: ['metric', 'gauge', 'telemetry-chart']
    })

    expect(parsed.id).toBe('capteur-luminosite')
    expect(parsed.page).toBe('generic')
    expect(parsed.settings).toHaveLength(3)
    expect(parsed.topics).toHaveLength(2)
  })

  it('refuse un type personnalis? avec une cl? dupliqu?e dans la m?me collection', () => {
    const result = projectTypeCreateSchema.safeParse({
      id: 'type-invalide',
      version: 1,
      name: 'Type invalide',
      description: '',
      icon: 'cpu',
      category: 'Test',
      page: 'generic',
      metrics: [
        { key: 'temp', label: 'Temp A', unit: 'C', precision: 1 },
        { key: 'temp', label: 'Temp B', unit: 'C', precision: 1 }
      ],
      commands: [],
      settings: [],
      topics: [],
      widgets: []
    })
    expect(result.success).toBe(false)
  })

  it('refuse un r?glage dont la valeur par d?faut ne correspond pas au type', () => {
    const result = projectTypeCreateSchema.safeParse({
      id: 'type-bad-default',
      version: 1,
      name: 'Type invalide',
      description: '',
      icon: 'cpu',
      category: 'Test',
      page: 'generic',
      metrics: [],
      commands: [],
      settings: [
        { key: 'interval', label: 'Intervalle', kind: 'number', default: 'rapide' }
      ],
      topics: [],
      widgets: []
    })
    expect(result.success).toBe(false)
  })

  it("refuse un type personnalis? qui n'est pas sur la page g?n?rique", () => {
    const result = projectTypeCreateSchema.safeParse({
      id: 'type-generique',
      version: 1,
      name: 'Type g?n?rique',
      description: '',
      icon: 'cpu',
      category: 'Test',
      page: 'weather-station',
      metrics: [],
      commands: [],
      settings: [],
      topics: [],
      widgets: []
    })
    expect(result.success).toBe(false)
  })

  it('les types int?gr?s restent valides et non modifi?s structurellement', () => {
    const weather = BUILTIN_PROJECT_TYPES.find((t) => t.id === 'weather-station')
    expect(weather).toBeDefined()
    expect(weather?.settings?.length).toBeGreaterThan(0)
    expect(weather?.topics?.length).toBeGreaterThan(0)
    expect(projectTypeDefinitionSchema.safeParse(weather).success).toBe(true)
  })
})
