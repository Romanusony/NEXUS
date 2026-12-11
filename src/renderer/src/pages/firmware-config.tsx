import { useMemo, useState } from 'react'
import { useI18n } from '../hooks/use-i18n'
import { Copy, RefreshCw } from 'lucide-react'
import { PageHeader } from '../components/page-header'
import { Button, Card, CardHeader } from '../components/ui'

interface WifiNetwork { ssid: string; signal: number | null; security: string | null }

export function FirmwareConfigPage(): React.JSX.Element {
  const { t } = useI18n()
  const [wifiSsid, setWifiSsid] = useState('')
  const [wifiPassword, setWifiPassword] = useState('')
  const [wifiNetworks, setWifiNetworks] = useState<WifiNetwork[]>([])
  const [wifiScanning, setWifiScanning] = useState(false)
  const [wifiMessage, setWifiMessage] = useState('')
  const [deviceId, setDeviceId] = useState('esp32-salon')
  const [broker, setBroker] = useState('192.168.1.39')
  const [user, setUser] = useState('nexus-device')
  const [password, setPassword] = useState('REMPLACER_PAR_LE_MOT_DE_PASSE')
  const [intervalSeconds, setIntervalSeconds] = useState(30)
  const intervalMs = intervalSeconds * 1000
  const wifiSsidValue = wifiSsid || 'VOTRE_WIFI'
  const wifiPasswordValue = wifiPassword || 'VOTRE_MOT_DE_PASSE_WIFI'

  const scanWifi = async (): Promise<void> => {
    setWifiScanning(true)
    setWifiMessage('')
    try {
      const result = await window.nexus.wifi.scan()
      if (!result.ok) throw new Error(result.error.message)
      setWifiNetworks(result.data)
      setWifiMessage(result.data.length ? `${result.data.length} reseau(x) Wi-Fi detecte(s).` : 'Aucun reseau Wi-Fi detecte. Verifie que le Wi-Fi est active sur ce PC.')
    } catch (cause) {
      setWifiNetworks([])
      setWifiMessage(cause instanceof Error ? cause.message : 'Impossible de scanner les reseaux Wi-Fi.')
    } finally {
      setWifiScanning(false)
    }
  }

  const code = useMemo(() => {
    const q = '"'
    return `// ESP32 Arduino - dependance PubSubClient
#include <WiFi.h>
#include <PubSubClient.h>
const char* WIFI_SSID = ${q}${wifiSsidValue}${q};
const char* WIFI_PASSWORD = ${q}${wifiPasswordValue}${q};
const char* MQTT_HOST = ${q}${broker}${q};
const int MQTT_PORT = 1883;
const char* MQTT_USER = ${q}${user}${q};
const char* MQTT_PASSWORD = ${q}${password}${q};
const char* DEVICE_ID = ${q}${deviceId}${q}; // meme ID que dans NEXUS
// {t('firmware.intervalSeconds')}. NEXUS peut la modifier via report_interval_seconds.
unsigned long measureIntervalMs = ${intervalMs};
WiFiClient wifi; PubSubClient mqtt(wifi);
unsigned long lastMeasure = 0; unsigned long sequenceNumber = 0;

void publishState(const char* status) {
  String payload = String("{${q}schema${q}:1,${q}status${q}:${q}") + status + "${q},${q}fw${q}:${q}nexus-esp32-demo${q}}";
  mqtt.publish((String("nexus/v1/") + DEVICE_ID + "/state").c_str(), payload.c_str(), true);
}

void publishConfigAck(unsigned long revision) {
  String payload = String("{${q}schema${q}:1,${q}revision${q}:") + revision + ",${q}applied${q}:true,${q}settings${q}:{${q}report_interval_seconds${q}:" + (measureIntervalMs / 1000) + "}}";
  mqtt.publish((String("nexus/v1/") + DEVICE_ID + "/config/state").c_str(), payload.c_str(), true);
}

void onMqttMessage(char* topic, byte* payload, unsigned int length) {
  String t(topic);
  if (!t.endsWith("/config/set")) return;
  String body; body.reserve(length);
  for (unsigned int i = 0; i < length; i++) body += (char)payload[i];
  // Lecture simple du champ report_interval_seconds (JSON plat attendu depuis NEXUS).
  int key = body.indexOf("${q}report_interval_seconds${q}:");
  if (key >= 0) {
    long seconds = body.substring(key + 26).toInt();
    if (seconds >= 1 && seconds <= 3600) measureIntervalMs = (unsigned long)seconds * 1000UL;
  }
  int revKey = body.indexOf("${q}revision${q}:");
  unsigned long revision = revKey >= 0 ? (unsigned long)body.substring(revKey + 11).toInt() : 0;
  publishConfigAck(revision);
}

void connectMqtt() {
  while (!mqtt.connected()) {
    mqtt.setBufferSize(1024);
    if (mqtt.connect(DEVICE_ID, MQTT_USER, MQTT_PASSWORD,
        (String("nexus/v1/") + DEVICE_ID + "/state").c_str(), 1, true,
        "{${q}schema${q}:1,${q}status${q}:${q}offline${q}}")) break;
    delay(2000);
  }
  mqtt.subscribe((String("nexus/v1/") + DEVICE_ID + "/config/set").c_str());
  publishState("online");
}

void setup() {
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  while (WiFi.status() != WL_CONNECTED) delay(250);
  mqtt.setServer(MQTT_HOST, MQTT_PORT);
  mqtt.setCallback(onMqttMessage);
  connectMqtt();
}

void loop() {
  if (!mqtt.connected()) connectMqtt();
  mqtt.loop();
  if (millis() - lastMeasure >= measureIntervalMs) {
    lastMeasure = millis();
    ++sequenceNumber;
    float temperature = 21.4; // remplacer par la lecture reelle du capteur
    String payload = String("{${q}schema${q}:1,${q}ts${q}:") + millis() +
      ",${q}seq${q}:" + sequenceNumber + ",${q}values${q}:{${q}temperature${q}:" + temperature + "}}";
    mqtt.publish((String("nexus/v1/") + DEVICE_ID + "/telemetry").c_str(), payload.c_str());
  }
}`
  }, [broker, user, password, deviceId, intervalMs, wifiSsidValue, wifiPasswordValue])

  return <div className="space-y-5"><PageHeader title={t('firmware.title')} description={t('firmware.subtitle')} />
    <Card><CardHeader title={t('firmware.wifiTitle')} description={t('firmware.wifiDesc')}/>
      <div className="grid gap-3 p-4 sm:grid-cols-2">
        <label className="text-xs text-muted">{t('firmware.ssid')}
          <div className="mt-1 flex gap-2">
            <input value={wifiSsid} type="text" onChange={e=>setWifiSsid(e.target.value)} placeholder={t('firmware.ssidPlaceholder')} className="min-w-0 flex-1 rounded border border-border bg-raised px-3 py-2 text-text"/>
            <Button variant="subtle" onClick={() => void scanWifi()} disabled={wifiScanning}>
              <RefreshCw size={14} className={wifiScanning ? 'animate-spin' : undefined} />
              {wifiScanning ? t('firmware.scanning') : t('firmware.scan')}
            </Button>
          </div>
        </label>
        <label className="text-xs text-muted">{t('firmware.password')}<input value={wifiPassword} type="password" onChange={e=>setWifiPassword(e.target.value)} placeholder={t('firmware.password')} className="mt-1 w-full rounded border border-border bg-raised px-3 py-2 text-text"/></label>
      </div>
      {wifiNetworks.length > 0 ? <div className="px-4 pb-2">
        <label className="text-xs text-muted">{t('firmware.wifiNetworks')}
          <select value={wifiNetworks.some((n) => n.ssid === wifiSsid) ? wifiSsid : ''} onChange={(e) => setWifiSsid(e.target.value)} className="mt-1 block w-full rounded border border-border bg-raised px-3 py-2 text-sm text-text">
            <option value="">{t('firmware.selectNetwork')}</option>
            {wifiNetworks.map((network) => <option key={network.ssid} value={network.ssid}>{network.ssid}{network.signal !== null ? ` (${network.signal}%)` : ''}{network.security ? ` - ${network.security}` : ''}</option>)}
          </select>
        </label>
      </div> : null}
      {wifiMessage ? <p role="status" className="px-4 pb-4 text-xs text-muted">{wifiMessage}</p> : null}
    </Card>
    <Card><CardHeader title={t('firmware.paramsTitle')} description={t('firmware.paramsDesc')}/><div className="grid gap-3 p-4 sm:grid-cols-2">
      {[[t('firmware.deviceId'),deviceId,setDeviceId],[t('firmware.brokerIp'),broker,setBroker],[t('settings.mqtt.user'),user,setUser],[t('settings.mqtt.password'),password,setPassword]].map(([label,value,set])=><label key={label as string} className="text-xs text-muted">{label as string}<input value={value as string} type={(label as string).includes('Mot de passe')?'password':'text'} onChange={e=>(set as (v:string)=>void)(e.target.value)} className="mt-1 w-full rounded border border-border bg-raised px-3 py-2 text-text"/></label>)}
      <label className="text-xs text-muted">{t('firmware.intervalSeconds')}<input type="number" min="1" max="3600" step="1" value={intervalSeconds} onChange={e=>setIntervalSeconds(Math.max(1, Math.min(3600, Number(e.target.value) || 1)))} className="mt-1 block rounded border border-border bg-raised px-3 py-2 text-text"/></label>
    </div>
    <p className="px-4 pb-4 text-[11px] text-muted">{t('firmware.intervalHint')}</p>
    </Card>
    <Card><CardHeader title={t('firmware.codeTitle')} action={<Button variant="subtle" onClick={()=>void window.nexus.clipboard.writeText(code)}><Copy size={14}/>{t('firmware.copy')}</Button>}/><pre className="max-h-[55vh] overflow-auto whitespace-pre-wrap p-4 text-xs text-muted">{code}</pre></Card>
    <div className="space-y-1 text-xs text-muted">
      <p>{t('firmware.noteLib')}</p>
      <p>{t('firmware.noteConfig')}</p>
    </div>
  </div>
}
