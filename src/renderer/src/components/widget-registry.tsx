import type { ComponentType } from 'react'
import { GoveeWidget } from './govee-control'
import { UsbMetricWidget } from './usb-metric-widget'
import {
  Activity,
  BarChart3,
  CircleDot,
  Cpu,
  Gauge,
  Image,
  List,
  MousePointerClick,
  RadioTower,
  Table,
  Thermometer,
  Lightbulb,
  type LucideIcon
} from 'lucide-react'
import type {
  DashboardWidgetConfig,
  DashboardWidgetType
} from '@shared/schemas/dashboard'
import type { DeviceRecord } from '@shared/types/project'
import {
  CommandWidget,
  DeviceStatusWidget,
  GaugeWidget,
  ImageWidget,
  IndicatorWidget,
  MetricWidget,
  StatDevicesWidget,
  StatMqttWidget,
  WledControlWidget,
  TableWidget,
  TelemetryChartWidget,
  type WidgetRenderProps
} from './dashboard-widgets'
import { widgetMetricOptions } from '../lib/widget-data'

export type WidgetDataSource =
  | 'device-metric'
  | 'device-table'
  | 'device-command'
  | 'govee'
  | 'usb'
  | 'wled'
  | 'image'
  | 'none'

export interface WidgetDefinition {
  type: DashboardWidgetType
  label: string
  labelKey?: string
  description: string
  descriptionKey?: string
  icon: LucideIcon
  size: { w: number; h: number }
  dataSource: WidgetDataSource
  Component: ComponentType<WidgetRenderProps>
}

/**
 * Registre fermé : le seul moyen d'ajouter un widget est d'utiliser une entrée
 * de ce registre. Aucun composant arbitraire ni JavaScript utilisateur n'est
 * chargé au rendu.
 */
export const WIDGET_REGISTRY: Record<DashboardWidgetType, WidgetDefinition> = {
  metric: {
    type: 'metric',
    label: 'Mesure en direct',
    description: 'Grande valeur d’une métrique d’appareil ou d’une valeur interne.',
    icon: Thermometer,
    size: { w: 3, h: 3 },
    dataSource: 'device-metric',
    Component: MetricWidget
  },
  gauge: {
    type: 'gauge',
    label: 'Jauge',
    labelKey: 'widget.type.gauge',
    description: 'Jauge circulaire avec minimum, maximum et seuils.',
    descriptionKey: 'widget.type.gauge.desc',
    icon: Gauge,
    size: { w: 4, h: 5 },
    dataSource: 'device-metric',
    Component: GaugeWidget
  },
  indicator: {
    type: 'indicator',
    label: 'Indicateur',
    description: 'Pastille colorée selon la valeur et les seuils.',
    icon: CircleDot,
    size: { w: 4, h: 2 },
    dataSource: 'device-metric',
    Component: IndicatorWidget
  },
  'telemetry-chart': {
    type: 'telemetry-chart',
    label: 'Graphique historique',
    description: 'Historique 24 h d’une métrique.',
    icon: BarChart3,
    size: { w: 6, h: 5 },
    dataSource: 'device-metric',
    Component: TelemetryChartWidget
  },
  table: {
    type: 'table',
    label: 'Tableau',
    description: 'Plusieurs mesures d’un appareil dans un tableau.',
    icon: Table,
    size: { w: 5, h: 5 },
    dataSource: 'device-table',
    Component: TableWidget
  },
  image: {
    type: 'image',
    label: 'Image',
    description: 'Image http(s) avec légende, sans accès aux fichiers locaux.',
    icon: Image,
    size: { w: 5, h: 5 },
    dataSource: 'image',
    Component: ImageWidget
  },
  command: {
    type: 'command',
    label: 'Bouton de commande',
    description: 'Envoie une commande avec confirmation et retour d’état.',
    icon: MousePointerClick,
    size: { w: 3, h: 3 },
    dataSource: 'device-command',
    Component: CommandWidget
  },
  'device-status': {
    type: 'device-status',
    label: 'Liste appareils',
    description: 'Présence et dernière communication.',
    icon: List,
    size: { w: 6, h: 6 },
    dataSource: 'none',
    Component: DeviceStatusWidget
  },
  'stat-devices': {
    type: 'stat-devices',
    label: 'Statut appareils',
    labelKey: 'widget.type.statDevices',
    description: 'Nombre total et en ligne.',
    descriptionKey: 'widget.type.statDevices.desc',
    icon: Cpu,
    size: { w: 3, h: 3 },
    dataSource: 'none',
    Component: StatDevicesWidget
  },
  'stat-mqtt': {
    type: 'stat-mqtt',
    label: 'Statut MQTT',
    description: 'État du broker local.',
    icon: RadioTower,
    size: { w: 3, h: 3 },
    dataSource: 'none',
    Component: StatMqttWidget
  },
  'govee-control': {type:'govee-control',label:'Govee H613D',description:'Alimentation, couleur et luminosité par Bluetooth.',icon:Lightbulb,size:{w:5,h:5},dataSource:'govee',Component:GoveeWidget},
  'usb-metric': { type: 'usb-metric', label: 'Mesure USB', description: 'Valeur déclarée par le firmware.', icon: Activity, size: { w: 3, h: 2 }, dataSource: 'usb', Component: UsbMetricWidget },
  'wled-control': {
    type: 'wled-control',
    label: 'Contrôle WLED',
    description: 'Allume, éteint, règle la couleur et la luminosité d’un bandeau ou groupe WLED.',
    icon: Lightbulb,
    size: { w: 4, h: 3 },
    dataSource: 'wled',
    Component: WledControlWidget
  }
}

export const WIDGET_LIST: WidgetDefinition[] = [
  WIDGET_REGISTRY.metric,
  WIDGET_REGISTRY.gauge,
  WIDGET_REGISTRY.indicator,
  WIDGET_REGISTRY['telemetry-chart'],
  WIDGET_REGISTRY.table,
  WIDGET_REGISTRY.image,
  WIDGET_REGISTRY.command,
  WIDGET_REGISTRY['device-status'],
  WIDGET_REGISTRY['stat-devices'],
  WIDGET_REGISTRY['stat-mqtt'],
  WIDGET_REGISTRY['govee-control'],
  WIDGET_REGISTRY['usb-metric'],
  WIDGET_REGISTRY['wled-control']
]

/**
 * Configuration initiale d'un widget : prête à l'emploi quand un appareil
 * existe, sinon les champs requis restent à renseigner dans l'éditeur.
 */
export function seedWidgetConfig(
  type: DashboardWidgetType,
  devices: DeviceRecord[],
  wledStrips: Array<{ id: string }> = [],
  wledGroups: Array<{ id: string }> = []
): DashboardWidgetConfig {
  const definition = WIDGET_REGISTRY[type]
  const device = devices[0]
  const config: DashboardWidgetConfig = {}

  if (definition.dataSource === 'device-metric' && device) {
    config.deviceId = device.id
    config.metricKey = widgetMetricOptions(device)[0]?.key ?? 'temperature'
  }
  if (definition.dataSource === 'device-table' && device) {
    config.deviceId = device.id
  }
  if (definition.dataSource === 'device-command' && device) {
    config.deviceId = device.id
  }
  if (type === 'gauge') {
    config.min = 0
    config.max = 100
  }
  if (type === 'command') {
    config.confirm = true
  }
  if (type === 'wled-control') {
    const strip = wledStrips[0]
    const group = wledGroups[0]
    if (strip) {
      config.wledTargetType = 'strip'
      config.wledTargetId = strip.id
    } else if (group) {
      config.wledTargetType = 'group'
      config.wledTargetId = group.id
    }
  }
  return config
}
