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
    widgets: ['temperature', 'humidity', 'pressure', 'gauge', 'chart']
  },
  {
    id: 'plant-watering',
    version: 1,
    name: 'Arrosage intelligent',
    description: 'Surveillance de l’humidité du sol et pilotage local d’une pompe.',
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
    widgets: ['humidity', 'indicator', 'button']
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
    widgets: ['indicator', 'button', 'numeric-value']
  },
  {
    id: 'energy-monitor',
    version: 1,
    name: 'Suivi énergétique',
    description: 'Mesure de tension, courant et puissance d’un circuit.',
    icon: 'zap',
    category: 'Énergie',
    page: 'generic',
    metrics: [
      { key: 'voltage', label: 'Tension', unit: 'V', precision: 1 },
      { key: 'current', label: 'Courant', unit: 'A', precision: 2 },
      { key: 'power', label: 'Puissance', unit: 'W', precision: 1 }
    ],
    commands: [],
    widgets: ['numeric-value', 'chart', 'gauge']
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
    widgets: ['photo-viewer', 'gallery', 'brightness-control']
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
    widgets: ['numeric-value', 'text', 'indicator']
  }
]
