import {
  CloudSun,
  Cpu,
  Droplets,
  Gauge,
  Leaf,
  Lightbulb,
  Radio,
  Sun,
  Thermometer,
  Zap,
  type LucideIcon
} from 'lucide-react'
import type { ProjectIcon } from '@shared/schemas/project-type'

export const PROJECT_ICONS: Record<ProjectIcon, LucideIcon> = {
  cpu: Cpu,
  'cloud-sun': CloudSun,
  droplets: Droplets,
  zap: Zap,
  gauge: Gauge,
  sun: Sun,
  thermometer: Thermometer,
  radio: Radio,
  lightbulb: Lightbulb,
  leaf: Leaf
}

export const PROJECT_ICON_OPTIONS = (Object.keys(PROJECT_ICONS) as ProjectIcon[]).map((key) => ({
  value: key,
  icon: PROJECT_ICONS[key]
}))
