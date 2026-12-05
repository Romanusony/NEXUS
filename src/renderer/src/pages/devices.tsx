import { Cpu, Plus, Radar, ShieldCheck, Wifi } from 'lucide-react'
import { PageHeader } from '../components/page-header'
import { Badge, Button, Card, CardHeader, EmptyState } from '../components/ui'

export function DevicesPage(): React.JSX.Element {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Appareils"
        description="ESP32 détectés sur le réseau local ou ajoutés manuellement."
        action={
          <Button variant="primary" disabled>
            <Plus size={15} />
            Ajouter un appareil
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="p-4">
          <div className="flex items-center gap-2 text-sm font-medium">
            <Radar size={16} className="text-accent" />
            Découverte mDNS
          </div>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            Recherche des services <code className="font-mono">_nexus._tcp</code> sur le réseau
            local.
          </p>
          <Badge tone="neutral">Inactif</Badge>
        </Card>
        <Card className="p-4">
          <div className="flex items-center gap-2 text-sm font-medium">
            <Wifi size={16} className="text-accent" />
            Réseau local
          </div>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            Aucune exposition sur Internet. Tout passe par le broker local.
          </p>
          <Badge tone="success">Local uniquement</Badge>
        </Card>
        <Card className="p-4">
          <div className="flex items-center gap-2 text-sm font-medium">
            <ShieldCheck size={16} className="text-accent" />
            Identifiants dédiés
          </div>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            Un utilisateur MQTT et des ACL par appareil, générés par NEXUS.
          </p>
          <Badge tone="neutral">À configurer</Badge>
        </Card>
      </div>

      <Card>
        <CardHeader
          title="Appareils enregistrés"
          description="Les appareils appairés apparaîtront ici avec leur état de connexion."
        />
        <EmptyState
          icon={Cpu}
          title="Aucun appareil connecté"
          description="La découverte mDNS et l'appairage seront implémentés avec la couche MQTT. Un ajout manuel par adresse IP sera également disponible."
        />
      </Card>
    </div>
  )
}
