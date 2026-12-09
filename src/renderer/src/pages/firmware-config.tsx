import { useMemo, useState } from 'react'
import { Copy } from 'lucide-react'
import { PageHeader } from '../components/page-header'
import { Button, Card, CardHeader } from '../components/ui'

export function FirmwareConfigPage(): React.JSX.Element {
  const [deviceId, setDeviceId] = useState('esp32-salon')
  const [broker, setBroker] = useState('192.168.1.39')
  const [user, setUser] = useState('nexus-device')
  const [password, setPassword] = useState('REMPLACER_PAR_LE_MOT_DE_PASSE')
  const [interval, setInterval] = useState(5000)
  const code = useMemo(() => `// ESP32 Arduino — dépendance PubSubClient
#include <WiFi.h>
#include <PubSubClient.h>
const char* WIFI_SSID = "VOTRE_WIFI";
const char* WIFI_PASSWORD = "VOTRE_MOT_DE_PASSE_WIFI";
const char* MQTT_HOST = "${broker}";
const int MQTT_PORT = 1883;
const char* MQTT_USER = "${user}";
const char* MQTT_PASSWORD = "${password}";
const char* DEVICE_ID = "${deviceId}"; // même ID que dans NEXUS
const unsigned long MEASURE_INTERVAL_MS = ${interval};
WiFiClient wifi; PubSubClient mqtt(wifi);
unsigned long lastMeasure = 0; unsigned long sequenceNumber = 0;
void connectMqtt() {
  while (!mqtt.connected()) {
    if (mqtt.connect(DEVICE_ID, MQTT_USER, MQTT_PASSWORD,
        (String("nexus/v1/") + DEVICE_ID + "/state").c_str(), 1, true,
        "{\\"schema\\":1,\\"status\\":\\"offline\\"}")) break;
    delay(2000);
  }
  String state = String("{\\"schema\\":1,\\"status\\":\\"online\\",\\"fw\\":\\"1.0.0\\"}");
  mqtt.publish((String("nexus/v1/") + DEVICE_ID + "/state").c_str(), state.c_str(), true);
}
void setup() { WiFi.begin(WIFI_SSID, WIFI_PASSWORD); while (WiFi.status()!=WL_CONNECTED) delay(250); mqtt.setServer(MQTT_HOST, MQTT_PORT); connectMqtt(); }
void loop() {
  if (!mqtt.connected()) connectMqtt(); mqtt.loop();
  if (millis()-lastMeasure >= MEASURE_INTERVAL_MS) {
    lastMeasure=millis(); ++sequenceNumber;
    float temperature = 21.4; // remplacer par la lecture réelle du capteur
    String payload = String("{\\"schema\\":1,\\"ts\\":") + millis() +
      ",\\"seq\\":" + sequenceNumber + ",\\"values\\":{\\"temperature\\":" + temperature + "}}";
    mqtt.publish((String("nexus/v1/") + DEVICE_ID + "/telemetry").c_str(), payload.c_str());
  }
}`, [broker, user, password, deviceId, interval])
  return <div className="space-y-5"><PageHeader title="Configuration firmware" description="Génère un exemple MQTT ESP32 Arduino prêt à adapter à ton capteur." />
    <Card><CardHeader title="Paramètres de départ" description="Utilise l'adresse du broker et le compte partagé affichés dans Diagnostics."/><div className="grid gap-3 p-4 sm:grid-cols-2">
      {[["ID de l'appareil",deviceId,setDeviceId],["Adresse IP du broker",broker,setBroker],["Utilisateur MQTT",user,setUser],["Mot de passe MQTT",password,setPassword]].map(([label,value,set])=><label key={label as string} className="text-xs text-muted">{label as string}<input value={value as string} type={(label as string).includes('Mot de passe')?'password':'text'} onChange={e=>(set as (v:string)=>void)(e.target.value)} className="mt-1 w-full rounded border border-border bg-raised px-3 py-2 text-text"/></label>)}
      <label className="text-xs text-muted">Intervalle de mesure (ms)<input type="number" min="500" max="3600000" step="500" value={interval} onChange={e=>setInterval(Math.max(500,Number(e.target.value)))} className="mt-1 block rounded border border-border bg-raised px-3 py-2 text-text"/></label>
    </div></Card>
    <Card><CardHeader title="Code Arduino" action={<Button variant="subtle" onClick={()=>void window.nexus.clipboard.writeText(code)}><Copy size={14}/>Copier le code</Button>}/><pre className="max-h-[55vh] overflow-auto whitespace-pre-wrap p-4 text-xs text-muted">{code}</pre></Card>
    <p className="text-xs text-muted">Ajoute la bibliothèque PubSubClient dans Arduino IDE. Remplace la lecture d'exemple par ton capteur. Le firmware doit implémenter les réglages reçus si tu veux modifier l'intervalle depuis NEXUS.</p>
  </div>
}
