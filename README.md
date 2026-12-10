# NEXUS

Centre de pilotage personnel d'?lectronique (Electron + React + TypeScript).

NEXUS permet de g?rer des projets/appareils (ESP32, MQTT), visualiser la t?l?m?trie, piloter des appareils, cr?er des tableaux de bord et contr?ler des bandeaux WLED.

## Fonctionnalit?s (v1.5.0)

- **Projets & appareils** : cr?ation/?dition/suppression, types int?gr?s + types personnalis?s (sch?ma JSON versionn?, ?diteur, import/export, duplication).
- **MQTT local** : broker Mosquitto g?r? par NEXUS (ou broker existant), d?couverte/config appareil, t?l?m?trie, commandes, ?tat en ligne/hors ligne.
- **Tableaux de bord** : grille 12 colonnes, widgets configurables, layout persist?.
- **WLED** : d?couverte r?seau, ajout manuel IP, groupes, commande on/off/couleur/luminosit?, presets favoris, association bandeau ? projet.
- **Config firmware ESP** : g?n?ration d'un exemple Arduino (Wi-Fi/MQTT/cadence), scan Wi-Fi Windows (s?lection du SSID).
- **Notifications** : alertes locales + NTFY (optionnel).
- **Windows** : tray, d?marrage auto (option), reconnexion MQTT apr?s veille/reprise.

## Pr?requis

- Windows 10/11
- Node.js LTS
- npm
- (Optionnel) Mosquitto inclus dans \`vendor/mosquitto\` pour le broker g?r? par NEXUS

## D?marrage rapide (dev)

```powershell
cd NEXUS
npm.cmd install
npm.cmd run dev
```

## Validation

```powershell
npm.cmd run lint
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
```

Tests E2E (build local) :

```powershell
npm.cmd run test:e2e
```

## Build installateur Windows

```powershell
npm.cmd run build:win
```

Sortie : `release/phase12/nexus-<version>-setup.exe`

## Configuration ESP32 (r?sum?)

1. Dans NEXUS, ouvrir **Param?tres** / **Diagnostics** pour r?cup?rer les infos broker/compte.
2. Ouvrir **Configuration ESP** (page firmware) :
   - s?lectionner le Wi-Fi (bouton **Scanner** sur Windows) ou saisir le SSID,
   - saisir le mot de passe Wi-Fi (non sauvegard? par NEXUS),
   - renseigner l'ID appareil / broker / identifiants MQTT,
   - copier le code g?n?r? dans Arduino IDE.
3. Le firmware doit publier/?couter le namespace MQTT NEXUS (voir \`docs/MQTT_PROTOCOL.md\`).

Cadence de mesure ESP32 (firmware NEXUS) : \`report_interval_seconds\` (secondes, 1-3600), envoy? via config MQTT.

## WLED

1. Ouvrir la page **WLED**.
2. Cliquer **D?tecter** (mDNS/scan local) ou ajouter une IP manuellement.
3. Assigner un groupe/projet si besoin.
4. Charger les presets du bandeau et marquer des favoris.

Notes :
- NEXUS contr?le WLED en HTTP local (API JSON WLED).
- Les validations r?seau/mat?riel d?pendent de ton environnement.

## D?pannage MQTT

- Si le broker local ?choue au d?marrage, v?rifier les DLL Mosquitto (\`vendor/mosquitto\`) et le port.
- Si NEXUS n'est pas le gestionnaire du broker, la page Param?tres affiche le mode ?broker non g?r??.
- V?rifier les logs : \`%APPDATA%\\NEXUS\\logs\\main.log\`.
- Apr?s veille/reprise Windows, NEXUS tente une reconnexion MQTT automatique (v1.5.0+).

## Sauvegarde / export

- **Projet** : export/import JSON depuis la page Projets.
- **Type de projet** : export/import JSON depuis la section Types de projets.
- **Sauvegarde compl?te r?glages + dashboards** (v1.5.0+) :
  - Param?tres > ?Sauvegarde NEXUS? > **Exporter**
  - Param?tres > ?Sauvegarde NEXUS? > **Importer**
  - Inclut : r?glages, dashboards, layouts/widgets, th?mes/couleurs/WLED/favoris.

## Structure (rep?res)

- \`src/main\` : main Electron, IPC, DB SQLite, MQTT, services
- \`src/preload\` : bridge s?curis?
- \`src/renderer\` : UI React
- \`src/shared\` : sch?mas/types partag?s
- \`docs/\` : architecture, protocole MQTT, roadmap

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Protocole MQTT](docs/MQTT_PROTOCOL.md)
- [Roadmap](docs/ROADMAP.md)
- [Branding](docs/BRANDING.md)
