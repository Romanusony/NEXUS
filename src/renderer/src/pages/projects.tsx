import { Boxes, CloudSun, Droplets, Plus, ThermometerSun, Zap } from 'lucide-react'
import { PageHeader } from '../components/page-header'
import { Badge, Button, Card, EmptyState } from '../components/ui'

const templates = [
  {
    name: 'Station météo',
    description: "Température, humidité, pression et qualité de l'air.",
    icon: CloudSun,
    tone: 'bg-sky-500/10 text-sky-500'
  },
  {
    name: 'Arrosage intelligent',
    description: "Humidité du sol et pilotage d'une pompe.",
    icon: Droplets,
    tone: 'bg-cyan-500/10 text-cyan-500'
  },
  {
    name: 'Éclairage connecté',
    description: 'Relais, variateur et scènes personnalisées.',
    icon: Zap,
    tone: 'bg-amber-500/10 text-amber-500'
  },
  {
    name: 'Suivi énergétique',
    description: 'Consommation électrique en temps réel.',
    icon: ThermometerSun,
    tone: 'bg-emerald-500/10 text-emerald-500'
  }
]

export function ProjectsPage(): React.JSX.Element {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Projets"
        description="Un projet regroupe un ou plusieurs appareils et leurs tableaux de bord."
        action={
          <Button variant="primary" disabled>
            <Plus size={15} />
            Nouveau projet
          </Button>
        }
      />

      <Card>
        <EmptyState
          icon={Boxes}
          title="Aucun projet pour l'instant"
          description="La création de projets arrive à la prochaine étape, avec des modèles prêts à l'emploi et un éditeur de tableaux de bord."
          action={<Badge tone="accent">Disponible à l'étape suivante</Badge>}
        />
      </Card>

      <div>
        <h2 className="text-sm font-semibold">Modèles prévus</h2>
        <p className="mt-1 text-xs text-muted">
          Types de projets déclaratifs, extensibles sans exécuter de code arbitraire.
        </p>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          {templates.map(({ name, description, icon: Icon, tone }) => (
            <Card key={name} className="flex items-start gap-4 p-5 opacity-80">
              <span
                className={`flex size-10 shrink-0 items-center justify-center rounded-lg ${tone}`}
              >
                <Icon size={19} strokeWidth={1.8} />
              </span>
              <div>
                <div className="flex items-center gap-2">
                  <p className="text-sm font-medium">{name}</p>
                  <Badge tone="neutral">Bientôt</Badge>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-muted">{description}</p>
              </div>
            </Card>
          ))}
        </div>
      </div>
    </div>
  )
}
