// ESP32 USB : publie le temps réel depuis le démarrage ou la remise à zéro.
#include <Arduino.h>

char message[96];
size_t size = 0;
bool overflow = false;
bool identified = false;
unsigned long baseline = 0;
unsigned long lastPublished = 0;

void publishUptime() {
  Serial.print(F("{\"type\":\"telemetry\",\"values\":{\"uptime\":"));
  Serial.print((millis() - baseline) / 1000UL);
  Serial.println(F("}}"));
}

void processMessage() {
  if (strcmp(message, "HELLO NEXUS 1") == 0) {
    Serial.println(F("{\"type\":\"manifest\",\"schema\":1,\"id\":\"esp32-uptime-01\","
      "\"name\":\"ESP32 uptime\",\"projectType\":\"diagnostic\",\"firmware\":\"1.0.0\","
      "\"metrics\":[{\"id\":\"uptime\",\"label\":\"Temps de fonctionnement\",\"unit\":\"s\"}],"
      "\"commands\":[{\"id\":\"reset_counter\",\"label\":\"Remettre le compteur a zero\"}],"
      "\"widgets\":[{\"kind\":\"value\",\"metric\":\"uptime\"}]}"));
    identified = true;
  } else if (identified &&
             strcmp(message, "{\"schema\":1,\"type\":\"command\",\"id\":\"reset_counter\"}") == 0) {
    baseline = millis();
  } else {
    return;
  }
  lastPublished = millis();
  publishUptime();
}

void setup() {
  Serial.begin(115200);
}

void loop() {
  while (Serial.available() > 0) {
    const char c = Serial.read();
    if (c == '\n') {
      if (!overflow) {
        message[size] = '\0';
        processMessage();
      }
      size = 0;
      overflow = false;
    } else if (c != '\r' && !overflow) {
      if (size < sizeof(message) - 1) message[size++] = c;
      else overflow = true;
    }
  }
  if (identified && millis() - lastPublished >= 1000UL) {
    lastPublished = millis();
    publishUptime();
  }
}
