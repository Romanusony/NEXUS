# NEXUS — Personal Electronics Control Center

Application Windows locale pour centraliser, surveiller et contrôler des projets
électroniques connectés (ESP32, capteurs, stations météo, macropads, modules
domotiques, etc.).

NEXUS fonctionne uniquement sur le réseau local. Aucun cloud, aucun compte, aucun
serveur distant obligatoire. La communication principale utilise MQTT via un
broker Mosquitto local.

---

## Statut du projet

**Phase 2 — socle applicatif terminé.**

L'application est lançable et comprend :

- fenêtre Electron sécurisée (`contextIsolation`, `sandbox`, `nodeIntegration`
  désactivé, preload minimal, IPC validé par Zod);
- interface React 19 + TypeScript strict + Tailwind CSS 4;
- navigation entre Tableau de bord, Projets, Appareils, Diagnostics et
  Paramètres;
- thèmes sombre, clair et « suivre Windows », avec trois accents;
- barre de titre personnalisée et icône de notification (tray);
- verrou d'instance unique, fermeture vers le tray, démarrage automatique;
- base SQLite locale (`node:sqlite`, WAL, migrations) pour les réglages;
- journalisation `electron-log` avec rotation;
- page Diagnostics avec mesures réelles (CPU, mémoire, uptime, processus,
  taille de la base);
- CSP stricte en production.

Les fonctionnalités métier (projets, appareils, MQTT, station météo, widgets,
historique) arrivent dans les phases suivantes. Rien n'est simulé dans
l'interface : les états vides indiquent explicitement ce qui reste à connecter.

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
npm run build          # typecheck + build de production
npm start              # aperçu du build de production
npm run build:win      # installateur Windows NSIS
npm run format         # Prettier
```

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

Le processus principal est découpé en services (`settings`, `diagnostics`,
`app-info`), fenêtres (`main-window`, `tray`), IPC validé et base de données.
Le renderer ne reçoit que l'API exposée par `window.nexus`.

---

## Données et vie privée

Les données sont stockées dans `%APPDATA%/NEXUS/nexus.db`. Les journaux sont
dans `%APPDATA%/NEXUS/logs/`. Aucune télémétrie, aucun compte, aucun appel
réseau sortant.

---

## Prochaine étape

1. Phase 3 : registre de types de projets, CRUD projets et appareils, validation
   Zod, persistance SQLite.
2. Phase 4 : connexion MQTT centrale, supervision de Mosquitto, ACL par appareil,
   simulateur.
3. Phase 5 : station météo de bout en bout avec historique et graphiques.

---

## Licence et ressources

Les ressources graphiques appartiennent à l'utilisateur du projet. Les
dépendances open source seront documentées avec leurs licences au fil des
phases.
