# NEXUS â€” Personal Electronics Control Center

Application Windows locale pour centraliser, surveiller et contrÃ´ler des projets
Ã©lectroniques connectÃ©s (ESP32, capteurs, stations mÃ©tÃ©o, macropads, modules
domotiques, etc.).

NEXUS fonctionne en prioritÃ© sur le rÃ©seau local. Aucun cloud, aucun compte, aucun
serveur distant obligatoire. La communication principale utilise MQTT via un
broker Mosquitto local. Seules les notifications NTFY, optionnelles et
dÃ©sactivÃ©es par dÃ©faut, peuvent sortir vers un serveur externe.

---

## Statut du projet

**Phase 3 â€” projets et appareils terminÃ©e.**

**Phase 4 â€” intÃ©gration MQTT terminÃ©e.** Le client central, les abonnements,
la validation des messages, la prÃ©sence, les commandes acquittÃ©es et le
simulateur sont implÃ©mentÃ©s. Diagnostics configure la connexion et peut dÃ©marrer
Mosquitto avec authentification, compte partagÃ© pour les ESP32 et ACL par
clientId. La configuration dÃ©sirÃ©e/appliquÃ©e et la dÃ©couverte mDNS `_nexus._tcp`
sont disponibles. Un appareil autorisÃ© est reconnu automatiquement dÃ¨s sa
premiÃ¨re publication, sans projet Ã  sÃ©lectionner.

**Phase 5 â€” station mÃ©tÃ©o de bout en bout terminÃ©e.** Mesures MQTT rÃ©elles,
historique/graphiques, commandes, configuration persistante, transport USB/sÃ©rie
et alertes de seuil NEXUS fonctionnent. Le branchement et la configuration sont
documentÃ©s dans [`docs/STATION_METEO.md`](docs/STATION_METEO.md).

**Phase 6 â€” tableaux de bord terminÃ©e.** Grille 12 colonnes, plusieurs tableaux,
widgets de base, Ã©dition explicite et persistance SQLite sont opÃ©rationnels.

**Phase 7 â€” crÃ©ateur de widgets terminÃ©e.** Registre fermÃ© de composants,
schÃ©mas Zod par type, Ã©diteur visuel avec aperÃ§u en direct, duplication et
rÃ©utilisation. Aucun JavaScript utilisateur n'est exÃ©cutÃ©.

**Phase 9 â€” terminÃ©e.** RÃ©tention configurable, agrÃ©gats d'historique,
export CSV, sauvegarde/restauration SQLite, hystÃ©rÃ©sis/cooldown des alertes,
notifications Windows, un rappel quotidien configurable, les dÃ©clencheurs liÃ©s
Ã  lâ€™Ã©tat de connexion, les actions de commande/widget et le journal consultable
sont en place. Les tests de charge et de rÃ©tention passent.

**Phase 10 â€” terminÃ©e.** Le bundle widget sÃ©parÃ©, les fenÃªtres flottantes avec
position/taille/opacitÃ© persistÃ©es, le verrouillage, lâ€™option toujours au
premier plan, le panneau rapide du tray, lâ€™Ã©dition depuis un widget et la limite
de 12 fenÃªtres sont en place. Les fenÃªtres sont replacÃ©es dans la zone visible
des Ã©crans et leurs rÃ©glages sont testÃ©s aprÃ¨s rÃ©ouverture. Le build et les
104 tests passent.

**Phase 11 â€” terminÃ©e, sauf veille/reprise Windows.** Les 104 tests, le chemin
MQTT vers SQLite, le contrÃ´le dâ€™intÃ©gration Mosquitto, le rendu de 100 widgets
et le lot de 36 000 messages simulÃ©s passent. Playwright valide le build local
et la version empaquetÃ©e. Le soak dâ€™une heure avec 10 appareils a reÃ§u 35 770
messages sans rejet, avec 0,21 % de CPU moyen et une mÃ©moire privÃ©e stable entre
62 et 73 Mo. Le rapport dÃ©taillÃ© est dans
[`logs/phase11-mqtt-soak.json`](logs/phase11-mqtt-soak.json). Les routes
paresseuses ont rÃ©duit le bundle dâ€™entrÃ©e de 598 Ko Ã  112 Ko.

**Phase 12 â€” presque terminÃ©e.** Lâ€™installateur NSIS x64 est gÃ©nÃ©rÃ© dans
[`release/phase12/nexus-0.1.0-setup.exe`](release/phase12/nexus-0.1.0-setup.exe),
et lâ€™application empaquetÃ©e passe le smoke test Playwright sous Windows 11,
dont le rendu de 100 widgets en 445 ms. Le guide couvre les sauvegardes, les
mises Ã  jour et la dÃ©sinstallation. Les validations dâ€™installation et de
dÃ©sinstallation sur des VMs propres Windows 10 et 11 restent Ã  faire ; le
programme nâ€™est pas signÃ©.

L'application est lanÃ§able et comprend :

- fenÃªtre Electron sÃ©curisÃ©e (`contextIsolation`, `sandbox`, `nodeIntegration`
  dÃ©sactivÃ©, preload minimal, IPC validÃ© par Zod);
- interface React 19 + TypeScript strict + Tailwind CSS 4;
- navigation entre Tableau de bord, Projets, Appareils, Diagnostics et
  ParamÃ¨tres;
- thÃ¨mes sombre, clair et Â« suivre Windows Â», avec trois accents;
- barre de titre personnalisÃ©e et icÃ´ne de notification (tray);
- verrou d'instance unique, fermeture vers le tray, dÃ©marrage automatique;
- base SQLite locale (`node:sqlite`, WAL, migrations) pour les rÃ©glages, les
  projets et les appareils;
- journalisation `electron-log` avec rotation;
- page Diagnostics avec mesures rÃ©elles (CPU, mÃ©moire, uptime, processus,
  taille de la base);
- CSP stricte en production.
- client MQTT unique dans le processus principal, reconnexion automatique et
  six abonnements versionnÃ©s;
- identifiants MQTT chiffrÃ©s via le stockage sÃ©curisÃ© Windows;
- diagnostics MQTT en direct, validation Zod, mise Ã  jour de prÃ©sence et
  commandes QoS 1 avec accusÃ© et tentatives;
- simulateur ESP32 compatible avec le protocole NEXUS.
- dÃ©marrage/arrÃªt supervisÃ© du broker Mosquitto local et gÃ©nÃ©ration de son
  fichier de configuration, des mots de passe et des ACL;
- compte MQTT partagÃ© pour tous les ESP32, affichÃ© et copiable dans Diagnostics :
  seul le clientId (identique au `deviceId`) change dâ€™un appareil Ã  lâ€™autre;
- reconnaissance automatique des appareils autorisÃ©s, mÃªme sans projet, avec
  mesures visibles immÃ©diatement sur le tableau de bord.
- dÃ©couverte mDNS des annonces NEXUS, association par projet et configuration
  dÃ©sirÃ©e/appliquÃ©e avec rÃ©visions persistÃ©es.
- type de projet et firmware de travail MQTT pour le cadre photo ESP32-S3.

FonctionnalitÃ©s mÃ©tier disponibles :

- catalogue de types de projets dÃ©claratifs (station mÃ©tÃ©o, arrosage, Ã©clairage,
  Ã©nergie, capteur gÃ©nÃ©rique);
- crÃ©ation, modification et suppression de projets avec choix du modÃ¨le et de
  l'icÃ´ne;
- fiche projet avec appareils rattachÃ©s et capacitÃ©s du modÃ¨le (mÃ©triques,
  commandes, widgets prÃ©vus);
- fiche appareil dÃ©diÃ©e, accessible depuis le tableau de bord ou la liste, avec
  mesures en direct, alertes de seuil, commandes, configuration persistante et
  historique;
- alertes de seuil persistantes par appareil (>, â‰¥, <, â‰¤), dÃ©clenchÃ©es par la
  tÃ©lÃ©mÃ©trie MQTT ou USB/sÃ©rie, avec Ã©vÃ©nements actifs/rÃ©solus;
- notifications tÃ©lÃ©phone via NTFY lorsqu'une alerte se dÃ©clenche, configurables
  dans **ParamÃ¨tres** (serveur, topic, activation, envoi de test);
- tableaux de bord personnalisables : grille 12 colonnes, plusieurs tableaux,
  tableau par dÃ©faut, association Ã  un projet, Ã©dition explicite et sauvegarde
  automatique;
- crÃ©ateur de widgets dÃ©claratifs : mesure, jauge, indicateur, graphique
  historique, tableau, image, bouton de commande et statistiques internes,
  avec source appareil ou valeur NEXUS, unitÃ©, prÃ©cision, seuils, style et
  aperÃ§u en direct, sans aucun code utilisateur;
- transport USB/sÃ©rie natif configurable depuis NEXUS, en complÃ©ment de MQTT;
- ajout, modification et suppression d'appareils avec identifiant MQTT unique,
  adresse IP, MAC, modÃ¨le et firmware;
- gestion des photos de la carte SD du cadre depuis NEXUS : aperÃ§u,
  tÃ©lÃ©chargement, envoi d'une image recadrÃ©e et suppression;
- recherche, filtres, confirmations de suppression et Ã©tats vides explicites;
- import et export d'un projet et de ses appareils au format JSON, via les
  dialogues natifs de Windows.

Les Ã©tats des appareils ne deviennent rÃ©els qu'aprÃ¨s rÃ©ception d'un message MQTT
ou sÃ©rie valide.

---

## Documentation

| Document                                         | Contenu                                                                          |
| ------------------------------------------------ | -------------------------------------------------------------------------------- |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)   | Architecture technique complÃ¨te, sÃ©curitÃ©, performance, base de donnÃ©es, risques |
| [`docs/MQTT_PROTOCOL.md`](docs/MQTT_PROTOCOL.md) | Topics, payloads, prÃ©sence, commandes, ACL, configuration Mosquitto              |
| [`docs/STATION_METEO.md`](docs/STATION_METEO.md) | CÃ¢blage capteurs, configuration Wi-Fi/MQTT, seuils et alertes                    |
| [`docs/ROADMAP.md`](docs/ROADMAP.md)             | Phases 1 Ã  13, suivi des tÃ¢ches et validations                                   |
| [`docs/UTILISATION.md`](docs/UTILISATION.md)     | Installation, sauvegardes, mises Ã  jour et tests de charge                       |
| [`docs/DOC_POUR_INSTALLATEUR.md`](docs/DOC_POUR_INSTALLATEUR.md) | Contenu et vÃ©rifications Ã  reprendre sur le futur site public |
| [`docs/BRANDING.md`](docs/BRANDING.md)           | Palette, logo, typographie, rÃ¨gles d'interface                                   |

---

## Principes

- **Une seule connexion MQTT**, centralisÃ©e dans le processus principal.
- **Une seule base SQLite** locale, avec migrations, rÃ©tention et sauvegardes.
- **Aucun code arbitraire** dans les widgets ou les types de projets : uniquement
  des configurations JSON validÃ©es et des composants prÃ©dÃ©finis.
- **SÃ©curitÃ© Electron** : `contextIsolation`, `sandbox`, `nodeIntegration` off,
  IPC validÃ©, CSP stricte.
- **Performance** : Ã©vÃ©nementiel, pas de polling inutile, IPC groupÃ©, rendus
  ciblÃ©s, mode arriÃ¨re-plan lÃ©ger.
- **IdentitÃ© existante** : les logos et icÃ´nes fournis ne sont ni recrÃ©Ã©s ni
  modifiÃ©s.

---

## Environnement de dÃ©veloppement

| Outil       | Version installÃ©e | RÃ´le                                               |
| ----------- | ----------------- | -------------------------------------------------- |
| Windows 11  | build 26300       | Plateforme cible                                   |
| Node.js LTS | 26.14.0           | Build et exÃ©cution                                 |
| npm         | 11.21.3           | DÃ©pendances                                        |
| Git         | 2.56.1            | Versionnement                                      |
| Mosquitto   | 2.1.4             | Broker local livrÃ© avec NEXUS, lancÃ© Ã  la demande |
| Python 3.11 | 3.11.9            | Uniquement pour les scripts de branding            |

Electron, React, TypeScript et Tailwind sont des dÃ©pendances du projet installÃ©es
par npm ; elles n'ont pas besoin d'Ãªtre installÃ©es sÃ©parÃ©ment dans Windows.

## Changer d'ordinateur

Avant le dÃ©part, ferme complÃ¨tement NEXUS, puis lance
`scripts\Exporter-Transfert.ps1` dans PowerShell. Le ZIP crÃ©Ã© sur le Bureau
contient le code du projet (y compris les fichiers modifiÃ©s et non suivis) et
la base locale `nexus.db`. Copie ce ZIP sur le nouvel ordinateur avec une clÃ©
USB ou ton espace de stockage habituel.

Sur le nouvel ordinateur, extrais le ZIP, ouvre PowerShell dans le dossier du
projet transfÃ©rÃ© et lance :

```powershell
.\scripts\Installer-Transfert.ps1 -Archive "$HOME\Downloads\Transfert-NEXUS.zip"
```

Le script restaure la base, installe Node.js LTS, Git et Mosquitto avec `winget`
si celui-ci est disponible, puis rÃ©installe les dÃ©pendances et compile NEXUS.
Il refuse d'Ã©craser un dossier de destination existant. Ouvre ensuite le dossier
restaurÃ© dans Codex pour reprendre le dÃ©veloppement, ou lance
`Lancer-NEXUS.cmd` pour utiliser l'application.

Les mots de passe MQTT sont protÃ©gÃ©s par le chiffrement Windows de l'ancien
ordinateur et ne sont donc pas repris par le transfert. Reconfigure la connexion
MQTT dans **Diagnostics** sur le nouvel ordinateur. Le ZIP contient ta base et
tes fichiers de travail : conserve-le dans un emplacement privÃ©.

---

## Commandes

**Pour simplement lancer NEXUS :** double-clique sur `Lancer-NEXUS.cmd` Ã  la
racine du projet. Le script compile puis ouvre l'application.

```bash
npm install            # dÃ©pendances
npm run dev            # application en dÃ©veloppement (HMR)
npm run typecheck      # vÃ©rification TypeScript stricte
npm run lint           # ESLint
npm run test           # tests unitaires (Vitest)
npm run test:watch     # tests en mode surveillance
npm run mqtt:simulate -- --url mqtt://127.0.0.1:1884 --username nexus-device --id esp32-salon
npm run mqtt:integration # Mosquitto installÃ© requis ; teste auth, ACL, LWT et commandes
npm run build          # typecheck + build de production
npm start              # aperÃ§u du build de production
npm run build:win      # installateur Windows NSIS
npm run format         # Prettier
```

### Connecter un ESP32

1. Dans NEXUS, ouvre **Diagnostics â†’ Compte MQTT partagÃ© des ESP32**.
2. Recopie l'adresse, le port, l'utilisateur et le mot de passe dans le firmware.
   Pour le cadre photo fourni, copie `firmware/photo-frame-nexus/secrets.example.h`
   vers `firmware/photo-frame-nexus/secrets.h` : ce fichier local est ignorÃ© par
   Git et n'est jamais publiÃ©.
3. Change uniquement l'identifiant MQTT de l'appareil. Il doit Ãªtre **identique
   au `deviceId` du topic** (`nexus/v1/<deviceId>/...`) pour que les ACL `%c`
   autorisent l'appareil.
4. DÃ¨s sa premiÃ¨re publication, l'appareil apparaÃ®t automatiquement sur le
   tableau de bord, mÃªme sans projet.

---

## Structure

```text
assets/       identitÃ© visuelle existante (ne pas modifier)
build/        icÃ´ne de l'installateur
docs/         architecture, protocole, charte, roadmap
src/main/     processus principal Electron (logique privilÃ©giÃ©e)
src/preload/  pont IPC sÃ©curisÃ©
src/renderer/ interface React
src/shared/   types, schÃ©mas Zod, constantes
scripts/      gÃ©nÃ©ration des ressources de branding
tests/        tests unitaires
```

Le processus principal est dÃ©coupÃ© en services (`settings`, `app-info`,
`diagnostics`, `projects`, `devices`, `mqtt`), repositories SQLite, fenÃªtres
(`main-window`, `tray`), IPC validÃ© et base de donnÃ©es. Le renderer ne reÃ§oit
que l'API exposÃ©e par `window.nexus`.

---

## DonnÃ©es et vie privÃ©e

Les donnÃ©es sont stockÃ©es dans `%APPDATA%/NEXUS/nexus.db`. Les journaux sont
dans `%APPDATA%/NEXUS/logs/`. Aucune tÃ©lÃ©mÃ©trie, aucun compte. Aucun appel
rÃ©seau sortant par dÃ©faut ; si tu actives les notifications NTFY, seuls les
Ã©vÃ©nements d'alerte sont envoyÃ©s au serveur NTFY configurÃ©.

---

## Prochaine Ã©tape

1. Tester installation, dÃ©marrage, notifications et conservation des donnÃ©es sur des VMs propres Windows 10 et 11 ; vÃ©rifier la veille/reprise Windows.
2. VÃ©rifier lâ€™installateur NSIS sur des machines virtuelles propres Windows 10 et 11.

---

## Licence et ressources

Les ressources graphiques appartiennent Ã  l'utilisateur du projet. Les
dÃ©pendances open source seront documentÃ©es avec leurs licences au fil des
phases.
