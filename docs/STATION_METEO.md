# Station météo — branchement et configuration

Cette page décrit la station météo ESP32 utilisée comme premier projet réel de
NEXUS. Elle couvre le câblage des capteurs, la configuration Wi-Fi/MQTT et les
seuils d'alerte. Le protocole réseau est détaillé dans
[`MQTT_PROTOCOL.md`](MQTT_PROTOCOL.md).

## Matériel

| Élément            | Rôle                                                   |
| ------------------ | ------------------------------------------------------ |
| ESP32 (DevKit)     | Microcontrôleur, Wi-Fi, serveur web local de config    |
| BME280             | Température, humidité relative, pression atmosphérique |
| BH1750             | Luminosité (lux)                                       |
| SGP40              | Indice de composés organiques volatils (COV)           |
| Écran ST7789       | Affichage local des mesures et de l'état réseau        |
| Diviseur de tension| Mesure batterie sur GPIO 34 ou 35                      |

Les capteurs BME280, BH1750 et SGP40 partagent le même bus I²C. Le firmware
détecte automatiquement leur présence et publie uniquement les mesures
disponibles : une valeur absente n'est jamais inventée.

## Câblage

### Bus I²C (BME280 + BH1750 + SGP40)

| Signal | GPIO ESP32 |
| ------ | ---------- |
| SDA    | 25         |
| SCL    | 26         |
| VCC    | 3,3 V      |
| GND    | GND        |

Adresses I²C utilisées (détection automatique par le firmware) :

| Capteur | Adresse principale | Repli |
| ------- | ------------------ | ----- |
| BME280  | `0x76`             | `0x77` |
| BH1750  | `0x23`             | `0x5C` |
| SGP40   | `0x59`             | —     |

> Le SGP40 nécessite une période de stabilisation après la mise sous tension.
> Les premières mesures de COV peuvent être ignorées ou marquées indisponibles.

### Écran ST7789 (SPI matériel)

| Signal        | GPIO ESP32 |
| ------------- | ---------- |
| CS            | 5          |
| DC            | 16         |
| RST           | 17         |
| Rétroéclairage (BL) | 4    |
| SCK / SCLK    | 18 (SPI par défaut) |
| MOSI / SDA    | 23 (SPI par défaut) |

### Mesure de batterie

| Entrée              | GPIO ESP32 | Remarque                                   |
| ------------------- | ---------- | ------------------------------------------ |
| Batterie externe    | 34         | Diviseur de tension, facteur réglable      |
| Tension d'alimentation (VDET) | 35 | Facteur réglable                    |

Le firmware expose le choix de la broche, les facteurs d'échelle et les seuils
de tension (min/max) dans son interface web de configuration.

## Configuration Wi-Fi et MQTT

1. Au premier démarrage (ou si le Wi-Fi échoue), la station crée un point
   d'accès `192.168.4.1`. Connecte-toi à ce réseau puis ouvre cette adresse dans
   un navigateur.
2. Renseigne le SSID et le mot de passe Wi-Fi, puis enregistre.
3. Dans NEXUS, ouvre **Diagnostics → Compte MQTT partagé des ESP32** et recopie
   l'hôte, le port, l'utilisateur et le mot de passe.
4. Renseigne le `deviceId` NEXUS. Il doit être **identique au clientId MQTT** :
   `nexus/v1/<deviceId>/...`. Par défaut le firmware utilise `esp32-meteo`.

Valeurs par défaut du firmware local :

| Paramètre   | Valeur          |
| ----------- | --------------- |
| Hôte MQTT   | `192.168.1.20`  |
| Port MQTT   | `1884`          |
| Utilisateur | `nexus-device`  |
| deviceId    | `esp32-meteo`   |
| Topic racine| `nexus/v1/esp32-meteo` |

> Ces valeurs sont des **exemples génériques**. Le mot de passe MQTT réel n'est
> jamais versionné : il se configure sur la station et dans NEXUS localement.
> Si d'anciennes valeurs persistent après un changement, efface la mémoire NVS
> (`Preferences`) ou réenregistre la configuration depuis l'interface web de la
> station.

### Intervalle et calibration

- **Intervalle MQTT** : période de publication de la télémétrie (5 à 3600 s).
- **Corrections** : offsets de température et d'humidité pour ajuster le BME280.
- **NTFY** : la station peut envoyer ses propres alertes locales via un topic et
  un serveur NTFY configurables. Les alertes NEXUS ci-dessous sont indépendantes
  et gérées côté application (voir la section suivante).

## Alertes de seuil dans NEXUS

NEXUS embarque un petit moteur d'alertes à seuils (socle du futur moteur
d'automatisations de la phase 9) :

- une règle associe un appareil, une métrique, un opérateur (`>`, `≥`, `<`, `≤`)
  et un seuil ;
- la règle est évaluée à chaque télémétrie reçue par MQTT **ou** par USB/série ;
- un événement est créé lors du franchissement (front montant) puis résolu quand
  la mesure repasse du bon côté ;
- les règles et événements sont persistés dans SQLite ;
- l'état actif survit à un redémarrage de NEXUS.

Configuration :

1. Ouvre la fiche de la station (**Appareils → Station météo**).
2. Dans **Alertes de seuil**, choisis la mesure, la condition et le seuil, puis
   **Ajouter le seuil**.
3. Les règles peuvent être activées/désactivées ou supprimées ; les derniers
   événements et leur état (active/résolue) s'affichent juste en dessous.

Exemples utiles pour la station :

| Mesure      | Condition | Seuil  | Usage                          |
| ----------- | --------- | ------ | ------------------------------ |
| Température | `>`       | 30 °C  | Surchauffe de la pièce         |
| Humidité    | `>`       | 80 %   | Risque de condensation         |
| Pression    | `<`       | 990 hPa| Dégradation météo              |
| Luminosité  | `<`       | 20 lx  | Pièce anormalement sombre      |

## Notifications téléphone via NTFY

En plus de l'affichage dans NEXUS, une alerte déclenchée peut être envoyée sur
un téléphone avec [NTFY](https://ntfy.sh). Les notifications sont optionnelles
et désactivées par défaut.

1. Installe l'application **NTFY** sur le téléphone (Android/iOS) et abonne-toi
   à un serveur et à un topic.
2. Dans NEXUS, ouvre **Paramètres → Notifications téléphone (NTFY)**.
3. Renseigne le **serveur** (`https://ntfy.sh` ou ton serveur auto-hébergé) et
   le **topic** exact, puis **Enregistrer**.
4. Active **Envoyer les alertes par NTFY**, puis clique **Tester l'envoi** : le
   téléphone doit recevoir une notification de test.
5. Les prochains déclenchements d'alerte envoient l'appareil, la mesure, le
   seuil, la valeur mesurée et la date.

> Le topic NTFY sert de clé d'accès : choisis-le long et difficile à deviner.
> Seuls les déclenchements sont envoyés pour éviter le spam ; la résolution de
> l'alerte reste visible dans la fiche appareil. Le topic NTFY de NEXUS est
> indépendant de celui configuré dans le firmware de la station.

## Transport USB/série (alternative au Wi-Fi)

La station peut aussi être reliée en USB. NEXUS expose un transport série natif
configurable depuis la fiche appareil (port et débit), avec le même modèle de
messages que MQTT (`hello`, `state`, `telemetry`, `event`, `ack`, `config_state`).
Les alertes de seuil fonctionnent de la même façon sur ce transport.

## Dépannage

- **Aucune mesure dans NEXUS** : vérifie le broker, le compte partagé, le
  `deviceId` et les ACL `%c`. La station ne devient réelle qu'après réception
  d'un message valide.
- **Capteur absent** : vérifie l'alimentation 3,3 V, le bus I²C (GPIO 25/26) et
  l'adresse I²C. Le firmware bascule automatiquement sur l'adresse de repli.
- **Valeurs figées** : vérifie l'intervalle MQTT et la connexion Wi-Fi ; la
  reconnexion est automatique mais peut prendre quelques secondes.
- **Anciennes valeurs** : la NVS conserve la dernière configuration ; efface-la
  ou réenregistre depuis l'interface web.
