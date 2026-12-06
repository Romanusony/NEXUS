# NEXUS — Personal Electronics Control Center

Application Windows locale pour centraliser, surveiller et contrôler des projets
électroniques connectés (ESP32, capteurs, stations météo, macropads, modules
domotiques, etc.).

NEXUS fonctionne uniquement sur le réseau local. Aucun cloud, aucun compte, aucun
serveur distant obligatoire. La communication principale utilise MQTT via un
broker Mosquitto local.

---

## Statut du projet

**Phase 3 — projets et appareils terminée.**

**Phase 4 — intégration MQTT terminée.** Le client central, les abonnements,
la validation des messages, la présence, les commandes acquittées et le
simulateur sont implémentés. Diagnostics configure la connexion et peut démarrer
Mosquitto avec authentification, compte partagé pour les ESP32 et ACL par
clientId. La configuration désirée/appliquée et la découverte mDNS `_nexus._tcp`
sont disponibles. La phase 5 (station meteo de bout en bout) est validee : mesures MQTT reelles, historique/graphiques, commandes et configuration persistante fonctionnent. Les alertes NEXUS et la doc de branchement detaillee restent a faire. Un appareil autorisé est reconnu
automatiquement dès sa première publication, sans projet à sélectionner.

L'application est lançable et comprend :

- fenêtre Electron sécurisée (`contextIsolation`, `sandbox`, `nodeIntegration`
  désactivé, preload minimal, IPC validé par Zod);
- interface React 19 + TypeScript strict + Tailwind CSS 4;
- navigation entre Tableau de bord, Projets, Appareils, Diagnostics et
  Paramètres;
- thèmes sombre, clair et « suivre Windows », avec trois accents;
- barre de titre personnalisée et icône de notification (tray);
- verrou d'instance unique, fermeture vers le tray, démarrage automatique;
- base SQLite locale (`node:sqlite`, WAL, migrations) pour les réglages, les
  projets et les appareils;
- journalisation `electron-log` avec rotation;
- page Diagnostics avec mesures réelles (CPU, mémoire, uptime, processus,
  taille de la base);
- CSP stricte en production.
- client MQTT unique dans le processus principal, reconnexion automatique et
  six abonnements versionnés;
- identifiants MQTT chiffrés via le stockage sécurisé Windows;
- diagnostics MQTT en direct, validation Zod, mise à jour de présence et
  commandes QoS 1 avec accusé et tentatives;
- simulateur ESP32 compatible avec le protocole NEXUS.
- démarrage/arrêt supervisé du broker Mosquitto local et génération de son
  fichier de configuration, des mots de passe et des ACL;
- compte MQTT partagé pour tous les ESP32, affiché et copiable dans Diagnostics :
  seul le clientId (identique au `deviceId`) change d’un appareil à l’autre;
- reconnaissance automatique des appareils autorisés, même sans projet, avec
  mesures visibles immédiatement sur le tableau de bord.
- découverte mDNS des annonces NEXUS, association par projet et configuration
  désirée/appliquée avec révisions persistées.
- type de projet et firmware de travail MQTT pour le cadre photo ESP32-S3.

Fonctionnalités métier disponibles :

- catalogue de types de projets déclaratifs (station météo, arrosage, éclairage,
  énergie, capteur générique);
- création, modification et suppression de projets avec choix du modèle et de
  l'icône;
- fiche projet avec appareils rattachés et capacités du modèle (métriques,
  commandes, widgets prévus);
- fiche appareil dédiée, accessible depuis le tableau de bord ou la liste, avec
  mesures en direct, commandes, configuration persistante et historique;
- ajout, modification et suppression d'appareils avec identifiant MQTT unique,
  adresse IP, MAC, modèle et firmware;
- gestion des photos de la carte SD du cadre depuis NEXUS : aperçu,
  téléchargement, envoi d'une image recadrée et suppression;
- recherche, filtres, confirmations de suppression et états vides explicites;
- import et export d'un projet et de ses appareils au format JSON, via les
  dialogues natifs de Windows.

La validation avec ESP32 réel, les alertes, les widgets et les tableaux de bord
restent à réaliser. Le simulateur applique les réglages météo et prend en charge
les commandes d'intervalle et de redémarrage.
Les états des appareils ne deviennent réels qu'après réception d'un message MQTT
valide.

---

## Documentation

| Document                                         | Contenu                                                                          |
| ------------------------------------------------ | -------------------------------------------------------------------------------- |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)   | Architecture technique complète, sécurité, performance, base de données, risques |
| [`docs/MQTT_PROTOCOL.md`](docs/MQTT_PROTOCOL.md) | Topics, payloads, présence, commandes, ACL, configuration Mosquitto              |
| [`docs/BRANDING.md`](docs/BRANDING.md)           | Palette, logo, typographie, règles d'interface                                   |
| [`docs/ROADMAP.md`](docs/ROADMAP.md)             | Phases, tâches, critères d'acceptation                                           |

---

## Principes

- **Une seule connexion MQTT**, centralisée dans le processus principal.
- **Une seule base SQLite** locale, avec migrations, rétention et sauvegardes.
- **Aucun code arbitraire** dans les widgets ou les types de projets : uniquement
  des configurations JSON validées et des composants prédéfinis.
- **Sécurité Electron** : `contextIsolation`, `sandbox`, `nodeIntegration` off,
  IPC validé, CSP stricte.
- **Performance** : événementiel, pas de polling inutile, IPC groupé, rendus
  ciblés, mode arrière-plan léger.
- **Identité existante** : les logos et icônes fournis ne sont ni recréés ni
  modifiés.

---

## Environnement de développement

| Outil       | Version installée | Rôle                                               |
| ----------- | ----------------- | -------------------------------------------------- |
| Windows 11  | build 26300       | Plateforme cible                                   |
| Node.js LTS | 26.14.0           | Build et exécution                                 |
| npm         | 11.21.3           | Dépendances                                        |
| Git         | 2.56.1            | Versionnement                                      |
| Mosquitto   | 2.1.4             | Broker MQTT local (service Windows, écoute locale) |
| Python 3.11 | 3.11.9            | Uniquement pour les scripts de branding            |

Electron, React, TypeScript et Tailwind sont des dépendances du projet installées
par npm ; elles n'ont pas besoin d'être installées séparément dans Windows.

## Changer d'ordinateur

Avant le départ, ferme complètement NEXUS, puis lance
`scripts\Exporter-Transfert.ps1` dans PowerShell. Le ZIP créé sur le Bureau
contient le code du projet (y compris les fichiers modifiés et non suivis) et
la base locale `nexus.db`. Copie ce ZIP sur le nouvel ordinateur avec une clé
USB ou ton espace de stockage habituel.

Sur le nouvel ordinateur, extrais le ZIP, ouvre PowerShell dans le dossier du
projet transféré et lance :

```powershell
.\scripts\Installer-Transfert.ps1 -Archive "$HOME\Downloads\Transfert-NEXUS.zip"
```

Le script restaure la base, installe Node.js LTS, Git et Mosquitto avec `winget`
si celui-ci est disponible, puis réinstalle les dépendances et compile NEXUS.
Il refuse d'écraser un dossier de destination existant. Ouvre ensuite le dossier
restauré dans Codex pour reprendre le développement, ou lance
`Lancer-NEXUS.cmd` pour utiliser l'application.

Les mots de passe MQTT sont protégés par le chiffrement Windows de l'ancien
ordinateur et ne sont donc pas repris par le transfert. Reconfigure la connexion
MQTT dans **Diagnostics** sur le nouvel ordinateur. Le ZIP contient ta base et
tes fichiers de travail : conserve-le dans un emplacement privé.

---

## Commandes

**Pour simplement lancer NEXUS :** double-clique sur `Lancer-NEXUS.cmd` à la
racine du projet. Le script compile puis ouvre l'application.

```bash
npm install            # dépendances
npm run dev            # application en développement (HMR)
npm run typecheck      # vérification TypeScript stricte
npm run lint           # ESLint
npm run test           # tests unitaires (Vitest)
npm run test:watch     # tests en mode surveillance
npm run mqtt:simulate -- --url mqtt://127.0.0.1:1884 --username nexus-device --id esp32-salon
npm run mqtt:integration # Mosquitto installé requis ; teste auth, ACL, LWT et commandes
npm run build          # typecheck + build de production
npm start              # aperçu du build de production
npm run build:win      # installateur Windows NSIS
npm run format         # Prettier
```

### Connecter un ESP32

1. Dans NEXUS, ouvre **Diagnostics → Compte MQTT partagé des ESP32**.
2. Recopie l'adresse, le port, l'utilisateur et le mot de passe dans le firmware.
3. Change uniquement l'identifiant MQTT de l'appareil. Il doit être **identique
   au `deviceId` du topic** (`nexus/v1/<deviceId>/...`) pour que les ACL `%c`
   autorisent l'appareil.
4. Dès sa première publication, l'appareil apparaît automatiquement sur le
   tableau de bord, même sans projet.

---

## Structure

```text
assets/       identité visuelle existante (ne pas modifier)
build/        icône de l'installateur
docs/         architecture, protocole, charte, roadmap
src/main/     processus principal Electron (logique privilégiée)
src/preload/  pont IPC sécurisé
src/renderer/ interface React
src/shared/   types, schémas Zod, constantes
scripts/      génération des ressources de branding
tests/        tests unitaires
```

Le processus principal est découpé en services (`settings`, `app-info`,
`diagnostics`, `projects`, `devices`, `mqtt`), repositories SQLite, fenêtres
(`main-window`, `tray`), IPC validé et base de données. Le renderer ne reçoit
que l'API exposée par `window.nexus`.

---

## Données et vie privée

Les données sont stockées dans `%APPDATA%/NEXUS/nexus.db`. Les journaux sont
dans `%APPDATA%/NEXUS/logs/`. Aucune télémétrie, aucun compte, aucun appel
réseau sortant.

---

## Prochaine étape

1. Continuer la phase 5 : alertes et validation avec un ESP32 si disponible.
2. Phase 6 : tableaux de bord personnalisables et widgets.

---

## Licence et ressources

Les ressources graphiques appartiennent à l'utilisateur du projet. Les
dépendances open source seront documentées avec leurs licences au fil des
phases.
