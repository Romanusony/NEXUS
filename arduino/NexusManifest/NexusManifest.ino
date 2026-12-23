// Exemple USB Arduino Nano et ESP32. Utiliser une LED GPIO simple.
#ifndef NEXUS_OUTPUT_PIN
#define NEXUS_OUTPUT_PIN LED_BUILTIN
#endif

char line[128];
size_t used = 0;
bool overflow = false;

void reportState() {
  Serial.print(F("{\"type\":\"telemetry\",\"values\":{\"led\":"));
  Serial.print(digitalRead(NEXUS_OUTPUT_PIN) == HIGH ? F("true") : F("false"));
  Serial.println(F("}}"));
}

void handleLine() {
  if (strcmp(line, "HELLO NEXUS 1") == 0) {
    Serial.println(F("{\"type\":\"manifest\",\"schema\":1,\"id\":\"controleur-01\","
      "\"name\":\"Controleur atelier\",\"projectType\":\"controleur\",\"firmware\":\"1.0.0\","
      "\"capabilities\":[\"led\"],\"metrics\":[{\"id\":\"led\",\"label\":\"LED integree\"}],"
      "\"commands\":[{\"id\":\"toggle\",\"label\":\"Inverser la LED\"}],"
      "\"settings\":[{\"id\":\"led\",\"label\":\"Etat de la LED\",\"kind\":\"boolean\"}],"
      "\"widgets\":[{\"kind\":\"value\",\"metric\":\"led\"}]}"));
  } else if (strcmp(line, "{\"schema\":1,\"type\":\"command\",\"id\":\"toggle\"}") == 0) {
    digitalWrite(NEXUS_OUTPUT_PIN, !digitalRead(NEXUS_OUTPUT_PIN));
  } else if (strcmp(line, "{\"schema\":1,\"type\":\"setting\",\"id\":\"led\",\"value\":true}") == 0) {
    digitalWrite(NEXUS_OUTPUT_PIN, HIGH);
  } else if (strcmp(line, "{\"schema\":1,\"type\":\"setting\",\"id\":\"led\",\"value\":false}") == 0) {
    digitalWrite(NEXUS_OUTPUT_PIN, LOW);
  } else {
    return;
  }
  reportState();
}

void setup() {
  pinMode(NEXUS_OUTPUT_PIN, OUTPUT);
  Serial.begin(115200);
}

void loop() {
  while (Serial.available() > 0) {
    const char c = Serial.read();
    if (c == '\n') {
      if (!overflow) {
        line[used] = '\0';
        handleLine();
      }
      used = 0;
      overflow = false;
    } else if (c != '\r' && !overflow) {
      if (used < sizeof(line) - 1) line[used++] = c;
      else overflow = true;
    }
  }
}
