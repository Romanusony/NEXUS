// Modèle de configuration locale pour le cadre photo NEXUS.
// Copie ce fichier vers secrets.h, puis renseigne tes vraies valeurs.
// secrets.h est ignoré par Git : il ne doit jamais être publié.
#pragma once

#define FRAME_WIFI_SSID "REMPLACE_PAR_LE_NOM_DU_WIFI"
#define FRAME_WIFI_PASSWORD "REMPLACE_PAR_LE_MOT_DE_PASSE_WIFI"
#define FRAME_MQTT_HOST "192.168.1.100" // IP locale du PC NEXUS
#define FRAME_MQTT_PORT 1884
#define FRAME_DEVICE_ID "cadre-photo-01"
#define FRAME_MQTT_USERNAME "REMPLACE_PAR_L_UTILISATEUR_PARTAGE"
#define FRAME_MQTT_PASSWORD "REMPLACE_PAR_LE_MOT_DE_PASSE_PARTAGE"
#define FRAME_MQTT_CLIENT_ID FRAME_DEVICE_ID
