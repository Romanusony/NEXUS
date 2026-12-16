import type { ProjectTypeDefinition } from '../schemas/project-type'

export const BUILTIN_PROJECT_TYPES: ProjectTypeDefinition[] = [
  {
    id: 'weather-station',
    version: 1,
    name: 'Station météo',
    description: 'Température, humidité, pression et luminosité sur un ou plusieurs capteurs.',
    icon: 'cloud-sun',
    category: 'Environnement',
    page: 'weather-station',
    metrics: [
      { key: 'temperature', label: 'Température', unit: '°C', precision: 1 },
      { key: 'humidity', label: 'Humidité', unit: '%', precision: 1 },
      { key: 'pressure', label: 'Pression', unit: 'hPa', precision: 0 },
      { key: 'luminosity', label: 'Luminosité', unit: 'lx', precision: 0 }
    ],
    commands: [
      { key: 'restart', label: 'Redémarrer', kind: 'action' },
      { key: 'set_interval', label: 'Intervalle de mesure', kind: 'number', unit: 's' }
    ],
    settings: [
      { key: 'report_interval_seconds', label: 'Cadence de mesure et d’envoi', kind: 'number', unit: 's', min: 5, max: 3600, step: 1, default: 30 },
      { key: 'temperature_offset_c', label: 'Correction température', kind: 'number', unit: '°C', min: -50, max: 50, step: 0.1, default: 0 },
      { key: 'humidity_offset_pct', label: 'Correction humidité', kind: 'number', unit: '%', min: -100, max: 100, step: 0.1, default: 0 }
    ],
    topics: [
      { key: 'telemetry', label: 'Télémétrie', suffix: 'telemetry', direction: 'subscribe' },
      { key: 'state', label: 'État', suffix: 'state', direction: 'subscribe' },
      { key: 'command', label: 'Commande', suffix: 'command', direction: 'publish' },
      { key: 'config', label: 'Configuration', suffix: 'config', direction: 'publish' }
    ],
    widgets: ['metric', 'gauge', 'telemetry-chart']
  },
  {
    id: 'plant-watering',
    version: 1,
    name: 'Arrosage intelligent',
    description: "Surveillance de l'humidité du sol et pilotage local d'une pompe.",
    icon: 'droplets',
    category: 'Jardin',
    page: 'generic',
    metrics: [
      { key: 'soil_moisture', label: 'Humidité du sol', unit: '%', precision: 0 },
      { key: 'temperature', label: 'Température', unit: '°C', precision: 1 }
    ],
    commands: [
      { key: 'pump', label: 'Pompe', kind: 'boolean' },
      { key: 'water_now', label: 'Arroser maintenant', kind: 'action' }
    ],
    settings: [],
    topics: [],
    widgets: ['metric', 'indicator', 'command']
  },
  {
    id: 'smart-light',
    version: 1,
    name: 'Éclairage connecté',
    description: 'Relais, variateur et scènes lumineuses pilotés depuis NEXUS.',
    icon: 'lightbulb',
    category: 'Maison',
    page: 'generic',
    metrics: [
      { key: 'state', label: 'État', unit: null, precision: 0 },
      { key: 'brightness', label: 'Luminosité', unit: '%', precision: 0 },
      { key: 'power', label: 'Puissance', unit: 'W', precision: 1 }
    ],
    commands: [
      { key: 'power', label: 'Marche / arrêt', kind: 'boolean' },
      { key: 'set_brightness', label: 'Niveau', kind: 'number', unit: '%' }
    ],
    settings: [],
    topics: [],
    widgets: ['indicator', 'command', 'metric']
  },
  {
    id: 'energy-monitor',
    version: 1,
    name: 'Suivi énergétique',
    description: "Mesure de tension, courant et puissance d'un circuit.",
    icon: 'zap',
    category: 'Énergie',
    page: 'generic',
    metrics: [
      { key: 'voltage', label: 'Tension', unit: 'V', precision: 1 },
      { key: 'current', label: 'Courant', unit: 'A', precision: 2 },
      { key: 'power', label: 'Puissance', unit: 'W', precision: 1 }
    ],
    commands: [],
    settings: [],
    topics: [],
    widgets: ['metric', 'telemetry-chart', 'gauge']
  },
  {
    id: 'photo-frame',
    version: 1,
    name: 'Cadre photo connecté',
    description: 'Diaporama ESP32 avec écran ST7796, carte SD et commandes à distance.',
    icon: 'sun',
    category: 'Multimédia',
    page: 'generic',
    metrics: [
      { key: 'photos_count', label: 'Photos sur la carte SD', unit: 'photo(s)', precision: 0 },
      { key: 'current_photo', label: 'Photo affichée', unit: '#', precision: 0 },
      { key: 'brightness', label: 'Luminosité', unit: '%', precision: 0 },
      { key: 'slide_interval_s', label: 'Intervalle du diaporama', unit: 's', precision: 0 },
      { key: 'slideshow', label: 'Diaporama actif', unit: '0 / 1', precision: 0 }
    ],
    commands: [
      { key: 'next_photo', label: 'Photo suivante', kind: 'action' },
      { key: 'previous_photo', label: 'Photo précédente', kind: 'action' },
      { key: 'slideshow', label: 'Diaporama', kind: 'boolean' },
      { key: 'set_brightness', label: 'Luminosité', kind: 'number', unit: '%' },
      { key: 'set_interval', label: 'Intervalle du diaporama', kind: 'number', unit: 's' },
      { key: 'restart', label: 'Redémarrer le cadre', kind: 'action' }
    ],
    settings: [],
    topics: [],
    widgets: ['image', 'command', 'metric']
  },
  {
    id: 'generic-sensor',
    version: 1,
    name: 'Capteur générique',
    description: 'Projet libre pour un ESP32 de test ou une mesure personnalisée.',
    icon: 'cpu',
    category: 'Général',
    page: 'generic',
    metrics: [],
    commands: [],
    settings: [],
    topics: [],
    widgets: ['metric', 'indicator', 'table']
  }
]
