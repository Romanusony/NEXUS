import { useState } from 'react'
import { BluetoothSearching } from 'lucide-react'
import { request, useLinks } from '../hooks/use-links'
import { Button, Card } from '../components/ui'
import { PageHeader } from '../components/page-header'
import { GoveeControl } from '../components/govee-control'
import { errorMessage } from '../lib/api'
export default function GoveePage({ embedded = false }: { embedded?: boolean }) {
  const devices = useLinks().filter((l) => l.transport === 'ble')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  async function scan() {
    setBusy(true)
    setNotice('')
    try {
      await request({ op: 'scan' })
      setNotice(
        'Recherche terminée. Si ton bandeau est absent, ferme Govee Home et rapproche-le du PC.'
      )
    } catch (e) {
      setNotice(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="space-y-5">
      <PageHeader
        title="Govee"
        description="H613D · Bluetooth local"
        action={
          <Button variant="primary" disabled={busy} onClick={() => void scan()}>
            <BluetoothSearching size={16} />
            {busy ? 'Recherche…' : 'Rechercher'}
          </Button>
        }
      />
      <p className="text-xs text-muted">
        La connexion mémorise le bandeau et active la reconnexion automatique. Déconnecter suspend
        les tentatives.
      </p>
      {notice && (
        <p role="status" className="text-sm">
          {notice}
        </p>
      )}
      {!devices.length && (
        <Card className="p-6 text-sm text-muted">
          Aucun bandeau. Active le Bluetooth de Windows puis lance la recherche.
        </Card>
      )}
      {devices.map((l) => (
        <Card key={l.id} className="p-5">
          <GoveeControl link={l} compact={embedded} />
        </Card>
      ))}
    </div>
  )
}
