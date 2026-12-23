// NEXUS serial protocol v1. ASCII, LF, 115200 baud.
#include <Arduino.h>
char input[64];
byte used = 0;
bool overflowed = false;
bool blinking = false;
unsigned long lastChange = 0;

void report() {
  Serial.print(F("STATE "));
  Serial.print(digitalRead(LED_BUILTIN) == HIGH ? 1 : 0);
  Serial.println(blinking ? F(" 1") : F(" 0"));
}
void command() {
  if (!strcmp(input, "HELLO NEXUS 1")) {
    Serial.println(F("NEXUS 1 LED"));
    report();
    return;
  }
  if (!strcmp(input, "PING")) { Serial.println(F("PONG")); return; }
  if (!strcmp(input, "STATUS")) { report(); return; }
  if (!strcmp(input,"ON")) digitalWrite(LED_BUILTIN,HIGH);
  else if (!strcmp(input,"OFF")) digitalWrite(LED_BUILTIN,LOW);
  else if (!strcmp(input,"TOGGLE")) digitalWrite(LED_BUILTIN,!digitalRead(LED_BUILTIN));
  else if (!strcmp(input,"BLINK")) {
    lastChange=millis();
    digitalWrite(LED_BUILTIN,HIGH);
  } else { Serial.println(F("ERR UNKNOWN")); return; }
  blinking=!strcmp(input,"BLINK");
  Serial.print(F("ACK "));
  Serial.println(input);
  report();
}
void setup() {
  pinMode(LED_BUILTIN,OUTPUT);
  digitalWrite(LED_BUILTIN,LOW);
  Serial.begin(115200);
}
void loop() {
  if (Serial.available()) {
    char c=Serial.read();
    if (c=='\n') {
      input[used]=0;
      if (overflowed) Serial.println(F("ERR INVALID"));
      else if (used) command();
      used=0;
      overflowed=false;
    } else if (c!='\r') {
      if (used<sizeof(input)-1 && c>=32 && c<=126) input[used++]=c;
      else overflowed=true;
    }
  }
  if (blinking && millis()-lastChange>=500UL) {
    lastChange=millis();
    digitalWrite(LED_BUILTIN,!digitalRead(LED_BUILTIN));
    report();
  }
}
