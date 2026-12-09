import { useMemo, useState } from 'react'
import { Copy } from 'lucide-react'
import { PageHeader } from '../components/page-header'
import { Button, Card, CardHeader } from '../components/ui'

export function FirmwareConfigPage(): React.JSX.Element {
  const [deviceId, setDeviceId] = useState('esp32-salon')
  const [broker, setBroker] = useState('192.168.1.39')
  const [user, setUser] = useState('nexus-device')
  const [password, setPassword] = useState('REMPLACER_PAR_LE_MOT_DE_PASSE')
  const [intervalSeconds, setIntervalSeconds] = useState(30)
  const intervalMs = intervalSeconds * 1000
  const code = useMemo(() => `// ESP32 Arduino - dependance PubSubClient
#include <WiFi.h>
#include <PubSubClient.h>
const char* WIFI_SSID = "VOTRE_WIFI";
const char* WIFI_PASSWORD = "VOTRE_MOT_DE_PASSE_WIFI";
const char* MQTT_HOST = "${broker}";
const int MQTT_PORT = 1883;
const char* MQTT_USER = "${user}";
const char* MQTT_PASSWORD = "${password}";
const char* DEVICE_ID = "${deviceId}"; // meme ID que dans NEXUS
// Cadence de mesure (secondes). NEXUS peut la modifier via report_interval_seconds.
unsigned long measureIntervalMs = ${intervalMs};
WiFiClient wifi; PubSubClient mqtt(wifi);
unsigned long lastMeasure = 0; unsigned long sequenceNumber = 0;

void publishState(const char* status) {
  String payload = String("{"schema":1,"status":"") + status + "","fw":"nexus-esp32-demo"}";
  mqtt.publish((String("nexus/v1/") + DEVICE_ID + "/state").c_str(), payload.c_str(), true);
}

void publishConfigAck(unsigned long revision) {
  String payload = String("{"schema":1,"revision":") + revision + ","applied":true,"settings":{"report_interval_seconds":" + (measureIntervalMs / 1000) + "}}";
  mqtt.publish((String("nexus/v1/") + DEVICE_ID + "/config/state").c_str(), payload.c_str(), true);
}

void onMqttMessage(char* topic, byte* payload, unsigned int length) {
  String t(topic);
  if (!t.endsWith("/config/set")) return;
  String body; body.reserve(length);
  for (unsigned int i = 0; i < length; i++) body += (char)payload[i];
  // Lecture simple du champ report_interval_seconds (JSON plat attendu depuis NEXUS).
  int key = body.indexOf(""report_interval_seconds":");
  if (key >= 0) {
    long seconds = body.substring(key + 26).toInt();
    if (seconds >= 1 && seconds <= 3600) measureIntervalMs = (unsigned long)seconds * 1000UL;
  }
  int revKey = body.indexOf(""revision":");
  unsigned long revision = revKey >= 0 ? (unsigned long)body.substring(revKey + 11).toInt() : 0;
  publishConfigAck(revision);
}

void connectMqtt() {
  while (!mqtt.connected()) {
    mqtt.setBufferSize(1024);
    if (mqtt.connect(DEVICE_ID, MQTT_USER, MQTT_PASSWORD,
        (String("nexus/v1/") + DEVICE_ID + "/state").c_str(), 1, true,
        "{"schema":1,"status":"offline"}")) break;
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
    String payload = String("{"schema":1,"ts":") + millis() +
      ","seq":" + sequenceNumber + ","values":{"temperature":" + temperature + "}}";
    mqtt.publish((String("nexus/v1/") + DEVICE_ID + "/telemetry").c_str(), payload.c_str());
  }
}`, [broker, user, password, deviceId, intervalMs])
  return <div className="space-y-5"><PageHeader title="Configuration firmware" description="Genere un exemple MQTT ESP32 Arduino pret a adapter a ton capteur." />
    <Card><CardHeader title="Parametres de depart" description="Utilise l'adresse du broker et le compte partage affiches dans Parametres/Diagnostics."/><div className="grid gap-3 p-4 sm:grid-cols-2">
      {[["ID de l'appareil",deviceId,setDeviceId],["Adresse IP du broker",broker,setBroker],["Utilisateur MQTT",user,setUser],["Mot de passe MQTT",password,setPassword]].map(([label,value,set])=><label key={label as string} className="text-xs text-muted">{label as string}<input value={value as string} type={(label as string).includes('Mot de passe')?'password':'text'} onChange={e=>(set as (v:string)=>void)(e.target.value)} className="mt-1 w-full rounded border border-border bg-raised px-3 py-2 text-text"/></label>)}
      <label className="text-xs text-muted">Cadence de mesure (secondes)<input type="number" min="1" max="3600" step="1" value={intervalSeconds} onChange={e=>setIntervalSeconds(Math.max(1, Math.min(3600, Number(e.target.value) || 1)))} className="mt-1 block rounded border border-border bg-raised px-3 py-2 text-text"/></label>
    </div>
    <p className="px-4 pb-4 text-[11px] text-muted">Limite recommandee : 1 a 3600 secondes. NEXUS envoie le reglage <code>report_interval_seconds</code> (en secondes) via MQTT config.</p>
    </Card>
    <Card><CardHeader title="Code Arduino" action={<Button variant="subtle" onClick={()=>void window.nexus.clipboard.writeText(code)}><Copy size={14}/>Copier le code</Button>}/><pre className="max-h-[55vh] overflow-auto whitespace-pre-wrap p-4 text-xs text-muted">{code}</pre></Card>
    <div className="space-y-1 text-xs text-muted">
      <p>Ajoute la bibliotheque PubSubClient dans Arduino IDE. Remplace la lecture d'exemple par ton capteur.</p>
      <p>Ce firmware d'exemple applique <code>report_interval_seconds</code> recu depuis NEXUS et renvoie un accus? de config. Un firmware tiers doit implementer ce reglage pour que le changement depuis NEXUS ait un effet.</p>
    </div>
  </div>
}
