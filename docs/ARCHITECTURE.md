# NEXUS — Architecture technique

> **Statut : architecture cible et état d’avancement — phases 1 à 5.**
> Le socle applicatif est implémenté et testé. Les sections « historique »
> décrivent le point de départ ; le README et `docs/ROADMAP.md` font foi pour
> l’avancement présent.

---

## 1. Audit initial (historique, avant l’implémentation)

Cette section décrit l’état du dossier avant le démarrage du développement ;
elle ne reflète plus l’état actuel. Voir `README.md` et `docs/ROADMAP.md` pour
l’avancement présent.

### 1.1 État du dossier

Le dossier du projet était vide avant l'extraction du fichier
`NEXUS identite visuelle.zip`. Il contient désormais :

- `assets/branding/` : logos SVG, variantes clair/sombre, icônes PNG et ICO,
  icônes de notification Windows ;
- `scripts/generate_branding.py` : script de génération des ressources
  (Playwright + Pillow), conservé comme documentation de production.

**Aucun code applicatif, aucun `package.json`, aucun dépôt Git n'existe encore.**

### 1.2 Identité visuelle existante

L'identité est complète et ne doit pas être recréée. Elle repose sur :

- un symbole « N » en trois pans (bleu, turquoise, dégradé cyan) ;
- un logotype `NEXUS` dessiné en tracés SVG (aucune police à installer) ;
- des variantes pour fond sombre, fond clair, monochrome blanc et noir ;
- une icône d'application en tuile sombre arrondie ;
- des icônes de notification simplifiées pour 16 à 32 px ;
- des fichiers `.ico` prêts pour Electron et l'installateur Windows.

Palette relevée directement dans les SVG :

| Rôle                          | Couleur   |
| ----------------------------- | --------- |
| Fond sombre principal         | `#14171C` |
| Fond sombre alternatif        | `#0E1116` |
| Fond clair                    | `#F4F7FA` |
| Texte clair                   | `#F4F7FA` |
| Bleu                          | `#1D7FD6` |
| Turquoise                     | `#0E9FCB` |
| Cyan clair (début du dégradé) | `#7DD3FC` |
| Cyan (fin du dégradé)         | `#06B6D4` |
| Cyan vif (notification)       | `#22D3EE` |

La charte d'utilisation est détaillée dans `docs/BRANDING.md`.

### 1.3 Environnement de développement constaté

| Élément   | État                                                 |
| --------- | ---------------------------------------------------- |
| Windows   | Windows 11, build `10.0.26300`                       |
| Python    | 3.11.9 présent                                       |
| Node.js   | **absent du PATH**                                   |
| npm       | **absent du PATH**                                   |
| Git       | **absent du PATH**                                   |
| Mosquitto | **absent** (`C:\Program Files\mosquitto` inexistant) |
| `winget`  | disponible                                           |

Conséquence : l'implémentation ne peut pas commencer sans installer au minimum
Node.js LTS et Git. Mosquitto peut être installé ensuite, au moment de la phase
MQTT. Ces installations sont à valider (voir section 19).

---

## 2. Décisions structurantes

Ces choix sont proposés pour garantir légèreté, sécurité et évolutivité.

1. **Un seul processus Electron principal** porte toute la logique privilégiée :
   base de données, MQTT, projets, widgets, automatisations, fenêtres.
   Le renderer React ne fait que de l'affichage et des interactions.
2. **Une seule connexion MQTT**, dans le processus principal. Aucun projet,
   widget ou page ne crée sa propre connexion.
3. **SQLite via `node:sqlite`** (intégré à Node 24 fourni par Electron), en mode
   WAL, avec migrations versionnées. Aucun module natif à recompiler. Les
   écritures d'historique sont groupées par transactions.
4. **IPC typé et validé par Zod**. Pas de `ipcRenderer` générique exposé au
   renderer, pas d'accès direct à Node.js, à `fs` ou à `shell`.
5. **Types de projets déclaratifs** : un type décrit ses métriques, commandes,
   topics, réglages et widgets dans un schéma JSON validé. Les types créés par
   l'utilisateur ne contiennent jamais de JavaScript exécutable.
6. **Widgets déclaratifs** : composants React prédéfinis, configuration JSON
   validée, aucune exécution de code arbitraire, aucun HTML injecté.
7. **Deux bundles renderer** : l'application complète et un bundle séparé,
   minimal, pour les widgets flottants. Un widget ne charge pas toute l'app.
8. **Mode léger réel** : la fenêtre principale peut être détruite (pas seulement
   masquée) pour libérer sa mémoire, tout en conservant MQTT, automatisations,
   notifications et widgets.
9. **Broker Mosquitto géré par NEXUS** en processus enfant, sans privilèges
   administrateur. Un broker externe reste possible.
10. **Aucune dépendance au cloud.** Pas de télémétrie, pas de compte, pas de
    serveur distant, pas de mise à jour obligatoire.

---

## 3. Architecture globale

### 3.1 Processus

```text
┌──────────────────────────────────────────────────────────────┐
│ Processus principal Electron                                 │
│                                                              │
│  Cycle de vie · Fenêtres · Tray · Démarrage auto             │
│  IPC validé (Zod)                                            │
│  Projets · Appareils · Types de projets                      │
│  Gestionnaire MQTT unique · Broker Supervisor                │
│  Historique · Automatisations · Notifications                │
│  SQLite (better-sqlite3) · Sauvegardes · Journalisation      │
└───────────────▲──────────────────────────────▲───────────────┘
                │ IPC typé                     │ IPC typé
┌───────────────┴───────────────┐  ┌───────────┴───────────────┐
│ Renderer principal            │  │ Renderer widgets          │
│ React + Tailwind              │  │ Bundle minimal            │
│ Pages, dashboards, éditeurs   │  │ Fenêtres flottantes       │
│ Aucun accès Node.js           │  │ Aucun accès Node.js       │
└───────────────────────────────┘  └───────────────────────────┘

                 Réseau local uniquement
┌──────────────┐        MQTT         ┌──────────────────────┐
│ ESP32 / IoT  │ ◄─────────────────► │ Mosquitto local       │
└──────────────┘                     │ 1883 (ou 8883 TLS)   │
                                     └──────────▲───────────┘
                                                │
                                     Gestionnaire MQTT NEXUS
```

### 3.2 Flux de données

**Télémétrie entrante**

```text
ESP32 → Mosquitto → MqttManager → routeur de topics → validation Zod
      → présence appareil → bus d'événements interne
      → (a) store live renderer (lots de 100 ms)
      → (b) buffer d'historique (flush SQLite toutes les 5 s)
      → (c) moteur d'automatisations
      → (d) résolveur de widgets
```

**Commande sortante**

```text
Clic utilisateur → IPC validé → CommandService → validation
→ publication MQTT QoS 1 → attente ACK → journal de commande → UI
```

**Chargement d'un tableau de bord**

```text
Route renderer → IPC → DashboardService → SQLite
→ grille de widgets → chaque widget s'abonne au store live via sa liaison
```

Le renderer ne reçoit jamais l'intégralité du flux MQTT brut. Il reçoit
uniquement les valeurs utiles, regroupées et filtrées par le processus principal.

---

## 4. Arborescence cible

```text
nexus/
├─ assets/
│  └─ branding/                     # ressources existantes, inchangées
├─ build/                           # icônes et ressources d'installateur
├─ docs/
│  ├─ ARCHITECTURE.md
│  ├─ BRANDING.md
│  ├─ MQTT_PROTOCOL.md
│  └─ ROADMAP.md
├─ resources/
│  ├─ mosquitto/                    # modèles de configuration
│  └─ seed/                         # types de projets intégrés
├─ src/
│  ├─ main/
│  │  ├─ index.ts                   # point d'entrée
│  │  ├─ app/
│  │  │  ├─ bootstrap.ts
│  │  │  ├─ single-instance.ts
│  │  │  ├─ autostart.ts
│  │  │  └─ lifecycle.ts
│  │  ├─ windows/
│  │  │  ├─ main-window.ts
│  │  │  ├─ tray.ts
│  │  │  ├─ tray-panel.ts
│  │  │  ├─ widget-window.ts
│  │  │  └─ window-state.ts
│  │  ├─ ipc/
│  │  │  ├─ index.ts
│  │  │  ├─ guard.ts
│  │  │  ├─ channels.ts
│  │  │  └─ handlers/
│  │  │     ├─ projects.ts
│  │  │     ├─ devices.ts
│  │  │     ├─ mqtt.ts
│  │  │     ├─ dashboards.ts
│  │  │     ├─ widgets.ts
│  │  │     ├─ history.ts
│  │  │     ├─ automations.ts
│  │  │     ├─ settings.ts
│  │  │     ├─ backup.ts
│  │  │     └─ diagnostics.ts
│  │  ├─ core/
│  │  │  ├─ config.ts
│  │  │  ├─ logger.ts
│  │  │  ├─ paths.ts
│  │  │  ├─ event-bus.ts
│  │  │  ├─ errors.ts
│  │  │  └─ result.ts
│  │  ├─ db/
│  │  │  ├─ connection.ts
│  │  │  ├─ migrations/
│  │  │  ├─ repositories/
│  │  │  ├─ retention.ts
│  │  │  └─ backup.ts
│  │  ├─ mqtt/
│  │  │  ├─ manager.ts
│  │  │  ├─ state-machine.ts
│  │  │  ├─ topic-router.ts
│  │  │  ├─ subscriptions.ts
│  │  │  ├─ presence.ts
│  │  │  ├─ commands.ts
│  │  │  ├─ payloads.ts
│  │  │  ├─ broker-supervisor.ts
│  │  │  └─ broker-config.ts
│  │  ├─ projects/
│  │  │  ├─ service.ts
│  │  │  └─ repository.ts
│  │  ├─ project-types/
│  │  │  ├─ registry.ts
│  │  │  ├─ definitions.ts
│  │  │  └─ builtin/
│  │  │     ├─ weather-station.ts
│  │  │     ├─ thermometer.ts
│  │  │     ├─ macropad.ts
│  │  │     └─ generic-sensor.ts
│  │  ├─ devices/
│  │  │  ├─ service.ts
│  │  │  ├─ repository.ts
│  │  │  ├─ discovery.ts         # mDNS
│  │  │  └─ pairing.ts
│  │  ├─ history/
│  │  │  ├─ ingest.ts
│  │  │  ├─ query.ts
│  │  │  ├─ downsample.ts
│  │  │  └─ export.ts
│  │  ├─ widgets/
│  │  │  ├─ service.ts
│  │  │  ├─ registry.ts
│  │  │  ├─ data-resolver.ts
│  │  │  └─ window-manager.ts
│  │  ├─ dashboards/
│  │  │  └─ service.ts
│  │  ├─ automations/
│  │  │  ├─ engine.ts
│  │  │  ├─ triggers.ts
│  │  │  ├─ conditions.ts
│  │  │  ├─ actions.ts
│  │  │  └─ scheduler.ts
│  │  ├─ notifications/
│  │  │  └─ service.ts
│  │  ├─ diagnostics/
│  │  │  └─ service.ts
│  │  └─ services/
│  │     ├─ backup.ts
│  │     ├─ maintenance.ts
│  │     └─ metrics.ts
│  ├─ preload/
│  │  ├─ index.ts
│  │  └─ api/
│  ├─ renderer/
│  │  ├─ index.html
│  │  ├─ widget.html
│  │  └─ src/
│  │     ├─ main.tsx
│  │     ├─ widget.tsx
│  │     ├─ app/
│  │     │  ├─ router.tsx
│  │     │  ├─ providers.tsx
│  │     │  └─ layout/
│  │     ├─ pages/
│  │     ├─ features/
│  │     │  ├─ projects/
│  │     │  ├─ devices/
│  │     │  ├─ dashboards/
│  │     │  ├─ widgets/
│  │     │  ├─ automations/
│  │     │  ├─ history/
│  │     │  ├─ settings/
│  │     │  └─ diagnostics/
│  │     ├─ components/
│  │     │  ├─ ui/
│  │     │  ├─ charts/
│  │     │  └─ widgets/
│  │     ├─ stores/
│  │     ├─ hooks/
│  │     ├─ styles/
│  │     └─ lib/
│  └─ shared/
│     ├─ types/
│     ├─ schemas/
│     ├─ constants/
│     └─ utils/
├─ tests/
│  ├─ unit/
│  ├─ integration/
│  └─ e2e/
├─ electron.vite.config.ts
├─ electron-builder.yml
├─ package.json
├─ tsconfig.json
└─ .gitignore
```

---

## 5. Stack technique retenue

| Besoin              | Choix                                | Justification                                           |
| ------------------- | ------------------------------------ | ------------------------------------------------------- |
| Application Windows | Electron                             | Demandé, mature, accès tray/notifications/fenêtres      |
| UI                  | React 19 + TypeScript strict         | Écosystème, composants, typage                          |
| Build               | `electron-vite`                      | Gère main/preload/renderer, HMR, bundles séparés        |
| Packaging           | `electron-builder` + NSIS            | Installateur Windows, icônes, désinstallation           |
| Style               | Tailwind CSS 4 + variables CSS       | Thème clair/sombre, personnalisation                    |
| État UI             | Zustand + `useSyncExternalStore`     | Léger, sélecteurs précis, pas de re-rendus globaux      |
| Routage             | React Router (HashRouter)            | Compatible `file://`, simple                            |
| Validation          | Zod                                  | IPC, MQTT, widgets, types de projets                    |
| MQTT                | `mqtt` (MQTT.js)                     | Client unique, reconnexion, QoS, LWT                    |
| Broker              | Mosquitto                            | Demandé, léger, éprouvé, local                          |
| SQLite              | `node:sqlite` (intégré)              | Synchrone, transactions, WAL, aucune compilation native |
| Graphiques          | SVG natif pour séries temporelles    | Évite une dépendance de graphe pour les premières vues  |
| Grille dashboard    | `react-grid-layout`                  | Déplacement/redimensionnement fiables                   |
| Découverte          | `bonjour-service`                    | mDNS en Node, sans service externe                      |
| Journal             | `electron-log`                       | Rotation, fichiers, erreurs renderer                    |
| Icônes UI           | `lucide-react`                       | Légères, cohérentes, le logo reste inchangé             |
| Animations          | CSS d'abord, Framer Motion optionnel | Éviter les dépendances et animations permanentes        |

**Non retenus pour l'instant :** Redux (surdimensionné), TanStack Query (le flux
est événementiel, pas du cache HTTP), base ORM lourde (SQL préparé suffit),
framework UI complet (contrôle total du design NEXUS), marketplace de plugins
(complexité et surface de sécurité inutiles).

Les versions seront verrouillées dans `package-lock.json` à l'initialisation.

---

## 6. Sécurité Electron

### 6.1 Configuration des fenêtres

```ts
webPreferences: {
  contextIsolation: true,
  nodeIntegration: false,
  nodeIntegrationInWorker: false,
  sandbox: true,
  webSecurity: true,
  allowRunningInsecureContent: false,
  preload: /* chemin absolu contrôlé */
}
```

- `devTools` désactivés en production.
- Navigation externe bloquée (`will-navigate`).
- Ouverture de nouvelles fenêtres bloquée (`setWindowOpenHandler` → `deny`).
- `<webview>` interdit.
- Aucun contenu distant chargé : uniquement les fichiers de l'application.

### 6.2 Content Security Policy

```text
default-src 'self';
script-src 'self';
style-src 'self' 'unsafe-inline';
img-src 'self' data: nexus-asset:;
font-src 'self';
connect-src 'self';
object-src 'none';
base-uri 'none';
frame-ancestors 'none';
```

`'unsafe-inline'` n'est autorisé que pour les styles, car la grille et les
widgets utilisent des styles dynamiques. Aucun script inline.

### 6.3 IPC

- Canaux explicites et typés, déclarés dans `src/shared/constants/channels.ts`.
- Aucune fonction générique `invoke(channel, ...)` exposée au renderer.
- Chaque handler valide son entrée avec un schéma Zod.
- Vérification de l'expéditeur : seule une fenêtre connue de NEXUS peut appeler.
- Limites de taille, de fréquence et de profondeur des objets.
- Erreurs normalisées : le renderer reçoit un code et un message sûr, jamais une
  stack trace ou un secret.
- Les événements main → renderer sont eux aussi validés et limités aux canaux
  déclarés. Chaque abonnement retourne une fonction de désabonnement.

### 6.4 Secrets et broker

- Mot de passe MQTT chiffré avec `safeStorage` (DPAPI Windows).
- Le mot de passe n'est jamais renvoyé au renderer après enregistrement.
- Broker configuré avec `allow_anonymous false`, `password_file`, `acl_file`.
- Un utilisateur `nexus` pour l'application, un utilisateur par appareil.
- ACL par appareil : un ESP32 ne peut lire/écrire que ses propres topics.
- Broker non exposé à Internet. Aucune redirection de port.
- TLS local optionnel en phase ultérieure (port 8883, CA locale).
- Journaux : secrets masqués, taille limitée, rotation.

### 6.5 Widgets et types de projets

- Aucun `eval`, `new Function`, `dangerouslySetInnerHTML` ou script utilisateur.
- Composants, propriétés, couleurs, unités et formats issus d'une liste blanche.
- Texte affiché comme texte (React échappe déjà).
- Images utilisateur : PNG/JPEG/WebP uniquement, validation des octets magiques,
  stockage dans le dossier applicatif, protocole `nexus-asset://` contrôlé.
- SVG utilisateur refusé (risque de script embarqué).
- Configuration validée avant stockage et avant rendu.

### 6.6 Sauvegardes et fichiers

- Chemins construits dans le main, jamais depuis une chaîne renderer arbitraire.
- Accès limité au dossier de données NEXUS et aux chemins choisis via dialogues.
- Protection contre `..` et les liens symboliques.
- Restauration : validation du manifeste, contrôle de version, sauvegarde de
  sécurité automatique avant écrasement.

---

## 7. Gestion MQTT

Le détail complet (topics, payloads, QoS, présence, ACL, configuration
Mosquitto) se trouve dans `docs/MQTT_PROTOCOL.md`.

### 7.1 Principes

- **Un seul client MQTT** dans le processus principal.
- **Cinq abonnements de base** par wildcards, pas un abonnement par appareil.
- **Routeur de topics** : topic entrant → appareil → schéma → handler.
- **Reconnexion** avec backoff exponentiel et jitter, réabonnement explicite.
- **Présence** : LWT + `lastSeen` + seuil de péremption, sans polling par appareil.
- **Commandes** : identifiant unique, QoS 1, ACK, timeout, nombre de tentatives limité.
- **Validation** : taille maximale, JSON strict, schéma Zod, plages numériques.
- **Protection** : limite de débit par appareil, journalisation échantillonnée.
- **Backpressure** : file bornée ; télémétrie non critique abandonnée si saturation.

### 7.2 Topics par défaut

```text
nexus/v1/<deviceId>/telemetry
nexus/v1/<deviceId>/state
nexus/v1/<deviceId>/event
nexus/v1/<deviceId>/command
nexus/v1/<deviceId>/command/ack
nexus/v1/<deviceId>/config
nexus/v1/<deviceId>/config/state
```

Le préfixe `v1` permet de faire évoluer le protocole sans casser les appareils
existants. Un type de projet peut définir des topics supplémentaires, mais le
routeur central reste le seul point d'entrée.

### 7.3 Cycle de vie du broker

- NEXUS détecte Mosquitto (`PATH`, `C:\Program Files\mosquitto`, chemin choisi).
- Si Mosquitto est absent : assistant d'installation, pas d'échec silencieux.
- Si un broker écoute déjà sur le port : NEXUS s'y connecte au lieu d'en lancer un.
- Sinon, NEXUS lance Mosquitto en processus enfant avec sa configuration.
- Surveillance : test TCP, redémarrage avec backoff, arrêt propre à la fermeture.
- Port par défaut 1883, modifiable. Détection de conflit de port.
- Mode « broker externe » prévu pour un service Windows existant.

### 7.4 Implémentation de la phase 4

- Diagnostics enregistre l’URL, le nom d’utilisateur et le mot de passe MQTT ;
  le mot de passe est chiffré par `safeStorage` (DPAPI) et n’est jamais renvoyé
  au renderer après l’enregistrement.
- Si l’adresse est loopback et que le port est libre, `BrokerSupervisor`
  démarre Mosquitto avec `allow_anonymous false`, un `password_file`, un fichier
  ACL et une écoute limitée à loopback et aux IPv4 privées détectées. Il ne
  modifie pas le pare-feu Windows.
- Si le port est déjà utilisé, NEXUS considère le broker comme externe et tente
  de s’y connecter avec les identifiants saisis. Son démarrage et ses comptes
  ne sont alors pas gérés par NEXUS.
- Le compte applicatif peut lire/écrire `nexus/v1/#`. Un compte partagé
  `nexus-device` est généré pour les ESP32 ; son mot de passe aléatoire est
  affiché dans Diagnostics. L’ACL `pattern readwrite nexus/v1/%c/#` limite
  chaque appareil à son propre clientId.
- Un appareil autorisé qui publie pour la première fois est créé
  automatiquement dans SQLite, sans projet. Le tableau de bord affiche ses
  mesures immédiatement ; le rattachement à un projet reste optionnel.
- `MqttManager` centralise la connexion, les six abonnements, la validation
  Zod, les compteurs, le débit maximal de 20 messages/s par appareil et la
  mise à jour des appareils dans SQLite. Les commandes attendent un ACK QoS 1,
  réessaient deux fois et journalisent le résultat sans les arguments.
- L’interface Diagnostics affiche la connexion, l’état de Mosquitto, les
  compteurs, les erreurs, le dernier message et les abonnements.

La configuration désirée/appliquée est persistée par appareil et republiée à la
reconnexion ; l’interface suit la révision confirmée. La découverte mDNS annonce
les candidats dans Appareils et permet leur association à un projet avant le
provisionnement MQTT. La phase 4 est terminée sur le simulateur ; la validation
avec ESP32 réel et la gestion d’historique de télémétrie relèvent des phases
suivantes.

---

## 8. Projets, appareils et types de projets

### 8.1 Distinction importante

- **Type de projet** : modèle (station météo, thermomètre, macropad…).
- **Projet** : instance logique créée par l'utilisateur, liée à un type.
- **Appareil** : objet physique ESP32, avec un identifiant MQTT unique.

Un projet peut contenir **un ou plusieurs appareils** (par exemple une station
météo intérieure + un module extérieur). Un appareil peut exister sans projet
(phase de découverte ou de test). Cette séparation évite de bloquer l'évolution
future.

### 8.2 Fiche projet

Champs prévus : nom, type, description, icône, appareils associés, état de
connexion agrégé, dernière communication, configuration spécifique, widgets
compatibles, page dédiée.

### 8.3 Fiche appareil

Champs prévus : nom, identifiant MQTT, projet associé, adresse IP, adresse MAC,
modèle, version firmware, uptime, RSSI, état (`unknown`, `online`, `stale`,
`offline`, `error`), dernière communication, dernier état connu, identifiants.

**Aucune valeur n'est inventée.** Un champ indisponible est affiché comme
« Non disponible » et n'est jamais simulé.

### 8.4 Types de projets extensibles

Deux niveaux :

1. **Types intégrés** : modules TypeScript du dossier
   `src/main/project-types/builtin/`. Ils peuvent fournir une page React dédiée
   (station météo, macropad) et des widgets spécialisés.
2. **Types personnalisés** : définitions JSON stockées en SQLite, créées depuis
   l'interface. Ils utilisent une page générique pilotée par le schéma :
   métriques, commandes, réglages, topics, widgets compatibles. Aucun code
   exécutable n'est chargé.

Interface cible :

```ts
interface ProjectTypeDefinition {
  id: string
  version: number
  name: string
  description: string
  icon: string
  category: string
  metrics: MetricDefinition[]
  commands: CommandDefinition[]
  settingsSchema: unknown // JSON Schema / Zod validé
  topicPatterns: TopicPattern[]
  widgets: string[]
  dashboardPreset?: DashboardPreset
  page: 'weather-station' | 'macropad' | 'generic'
}
```

L'ajout d'un type personnalisé ne modifie pas le cœur : le registre le charge,
valide sa définition et la page générique l'affiche.

---

## 9. Tableaux de bord et widgets

### 9.1 Tableaux de bord

- Grille 12 colonnes, lignes de 40 px, breakpoints desktop/tablette.
- Plusieurs tableaux de bord, un tableau par défaut.
- Ajout, suppression, déplacement, redimensionnement des widgets.
- Mode édition explicite : la grille n'est pas déplaçable en usage normal.
- Sauvegarde locale débouncée (500 ms) dans SQLite.
- Possibilité d'associer un tableau à un projet.
- Widgets mémoïsés ; seuls ceux dont la donnée change se re-rendent.

### 9.2 Créateur de widgets

Un widget est une **instance de configuration** :

```json
{
  "type": "numeric-value",
  "title": "Température",
  "binding": { "source": "device", "deviceId": "station-01", "metric": "temperature" },
  "format": { "decimals": 1, "unit": "°C" },
  "style": { "accent": "cyan", "background": "surface", "borderRadius": 16 },
  "thresholds": [
    { "min": 0, "max": 10, "color": "blue" },
    { "min": 10, "max": 28, "color": "cyan" },
    { "min": 28, "max": 60, "color": "amber" }
  ]
}
```

Types prédéfinis : texte, valeur numérique, température, humidité, graphique,
jauge, indicateur circulaire, état connecté, bouton de commande, icône, image,
tableau, widget combiné.

Chaque type possède un schéma Zod de propriétés et un ensemble de capacités
(lecture, commande, historique). Le renderer choisit le composant dans un
registre fermé. Aucune propriété inconnue n'est rendue.

Personnalisation autorisée : taille, couleur d'accent, fond, bordure, arrondi,
typographie (taille/poids), icône, unité, décimales, format, seuils, source de
donnée, affichage du libellé, animation légère optionnelle.

### 9.3 Liaison aux données

Deux sources :

- `device` : `deviceId` + `metric` (valeur live et historique) ;
- `internal` : valeur calculée par NEXUS (nombre d'appareils en ligne, état du
  broker, dernière synchronisation, etc.).

Le résolveur central maintient un index `deviceId.metric → valeur` et notifie
les widgets abonnés. Les widgets ne connaissent pas MQTT.

### 9.4 Widgets Windows

Voir section 12.

---

## 10. Base de données SQLite

Fichier : `%APPDATA%/NEXUS/nexus.db` (chemin exact via `app.getPath('userData')`).

Le module `node:sqlite` intégré à Electron 45 (Node 24.23) est utilisé via
`DatabaseSync`. Ce choix évite `better-sqlite3`, la compilation native et Visual
Studio Build Tools. Vérifié sur l'environnement cible avant l'implémentation.

### 10.1 Réglages SQLite

```sql
PRAGMA journal_mode = WAL;
PRAGMA synchronous = NORMAL;
PRAGMA foreign_keys = ON;
PRAGMA busy_timeout = 5000;
PRAGMA temp_store = MEMORY;
```

### 10.2 Tables principales

| Table                | Rôle                                    |
| -------------------- | --------------------------------------- |
| `schema_migrations`  | Version du schéma                       |
| `app_settings`       | Paramètres clé/valeur                   |
| `project_types`      | Types intégrés et personnalisés         |
| `projects`           | Projets                                 |
| `devices`            | Appareils physiques                     |
| `device_credentials` | Identifiants MQTT chiffrés              |
| `series`             | Séries de mesures par appareil/métrique |
| `readings`           | Mesures brutes                          |
| `readings_1m`        | Agrégats par minute                     |
| `readings_1h`        | Agrégats par heure                      |
| `dashboards`         | Tableaux de bord                        |
| `widgets`            | Configurations de widgets               |
| `dashboard_widgets`  | Placement des widgets                   |
| `automations`        | Règles                                  |
| `automation_runs`    | Exécutions                              |
| `notifications`      | Notifications                           |
| `connection_events`  | Historique connexions                   |
| `command_log`        | Commandes et acquittements              |
| `backups`            | Sauvegardes                             |
| `mdns_candidates`    | Appareils découverts non associés       |

Implémentées à ce jour : `schema_migrations`, `app_settings`, `project_types`,
`projects` et `devices`. Les autres tables suivent leur phase respective ; les
migrations sont versionnées et appliquées automatiquement au démarrage.

### 10.3 Extrait de schéma

```sql
CREATE TABLE projects (
  id            TEXT PRIMARY KEY,
  type_id       TEXT NOT NULL REFERENCES project_types(id),
  name          TEXT NOT NULL,
  description   TEXT NOT NULL DEFAULT '',
  icon          TEXT NOT NULL DEFAULT 'cpu',
  config_json   TEXT NOT NULL DEFAULT '{}',
  created_at    INTEGER NOT NULL,
  updated_at    INTEGER NOT NULL,
  archived_at   INTEGER
);

CREATE TABLE devices (
  id             TEXT PRIMARY KEY,
  project_id     TEXT REFERENCES projects(id) ON DELETE SET NULL,
  name           TEXT NOT NULL,
  mqtt_client_id TEXT NOT NULL UNIQUE,
  ip             TEXT,
  mac            TEXT,
  model          TEXT,
  firmware       TEXT,
  status         TEXT NOT NULL DEFAULT 'unknown',
  last_seen_at   INTEGER,
  last_state_json TEXT,
  created_at     INTEGER NOT NULL,
  updated_at     INTEGER NOT NULL
);

CREATE TABLE series (
  id         INTEGER PRIMARY KEY,
  device_id  TEXT NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
  metric_key TEXT NOT NULL,
  unit       TEXT,
  UNIQUE (device_id, metric_key)
);

CREATE TABLE readings (
  series_id INTEGER NOT NULL REFERENCES series(id) ON DELETE CASCADE,
  ts        INTEGER NOT NULL,
  value     REAL,
  quality   INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (series_id, ts)
) WITHOUT ROWID;

CREATE TABLE readings_1m (
  series_id INTEGER NOT NULL,
  bucket_ts INTEGER NOT NULL,
  min REAL, max REAL, avg REAL,
  count INTEGER NOT NULL,
  PRIMARY KEY (series_id, bucket_ts)
) WITHOUT ROWID;

CREATE INDEX idx_devices_project ON devices(project_id);
CREATE INDEX idx_devices_status ON devices(status);
CREATE INDEX idx_connection_events_device ON connection_events(device_id, created_at);
CREATE INDEX idx_notifications_unread ON notifications(read_at, created_at);
CREATE INDEX idx_command_log_device ON command_log(device_id, sent_at);
```

Tous les horodatages sont stockés en **UTC, en millisecondes**. L'affichage est
converti en heure locale. Les données numériques sont validées avant insertion.

### 10.4 Rétention et croissance

Valeurs par défaut, configurables :

- mesures brutes : 7 jours ;
- agrégats 1 minute : 90 jours ;
- agrégats 1 heure : 730 jours ;
- événements de connexion : 30 jours ;
- journal de commandes : 30 jours ;
- notifications lues : 30 jours.

Un job de maintenance quotidien supprime les données expirées par lots, agrège
les mesures anciennes, puis exécute un `PRAGMA incremental_vacuum` si nécessaire.
La taille de la base est affichée dans le diagnostic. Aucun message MQTT brut
n'est stocké.

### 10.5 Écritures groupées

- Buffer en mémoire par série.
- Flush toutes les 5 secondes ou tous les 200 enregistrements.
- Une transaction par flush.
- Les valeurs live ne sont pas écrites une par une.
- Les agrégats sont calculés à partir des mesures brutes avant purge.

### 10.6 Export, sauvegarde, restauration

- Export CSV par série et par plage de dates, en streaming.
- Sauvegarde complète : base (via `VACUUM INTO`), configurations JSON, assets
  utilisateur, manifeste versionné.
- Restauration : validation du manifeste, contrôle de compatibilité, sauvegarde
  automatique de l'état actuel avant remplacement.
- Import/export de projets individuels au format JSON versionné.

---

## 11. Automatisations et notifications

### 11.1 Règles

Une règle contient :

- déclencheur : valeur seuil, changement d'état, horaire, démarrage ;
- conditions optionnelles : plage horaire, état d'un autre appareil, dernière
  exécution ;
- actions : notification Windows, commande MQTT, activation/désactivation d'un
  widget, écriture d'un événement ;
- anti-rebond : cooldown configurable, hystérésis pour les seuils ;
- état activé/désactivé et journal des exécutions.

Exemple :

```json
{
  "name": "Température élevée",
  "enabled": true,
  "trigger": {
    "type": "metric",
    "deviceId": "station-01",
    "metric": "temperature",
    "operator": ">",
    "value": 30
  },
  "conditions": [],
  "actions": [{ "type": "notification", "level": "warning", "title": "Température élevée" }],
  "cooldownSeconds": 300
}
```

Le moteur est local, événementiel, sans polling. Les règles sont validées par
Zod. Une règle défaillante est désactivée et journalisée, sans bloquer les autres.

### 11.2 Notifications Windows

- `Notification` d'Electron.
- `app.setAppUserModelId` cohérent avec le raccourci installé.
- Test obligatoire dans l'application packagée (les toasts peuvent ne pas
  s'afficher en développement).
- Historique local des notifications, lu/non lu.
- Regroupement pour éviter le spam.

---

## 12. Widgets Windows — possibilités et limites

### 12.1 Ce qui est réellement possible avec Electron

Electron permet des fenêtres :

- sans cadre, avec fond transparent ;
- toujours au premier plan (optionnelle) ;
- masquées de la barre des tâches ;
- déplaçables et redimensionnables ;
- avec position et taille persistées ;
- avec opacité et mode traversant (`setIgnoreMouseEvents`).

### 12.2 Ce qui n'est pas possible nativement

- Intégrer une fenêtre **derrière les icônes du bureau** comme un widget natif
  Windows 11.
- Ajouter un widget dans le panneau Widgets de Windows 11.
- S'ancrer au bureau comme Rainmeter.

Ces limites seront expliquées dans l'interface. Aucune fausse promesse.

### 12.3 Solution retenue

1. **Widgets flottants** : petites fenêtres Electron indépendantes, chargées par
   le bundle `widget.html`, avec position/taille mémorisées, toujours-au-dessus
   optionnel, opacité et mode édition.
2. **Panneau rapide** : fenêtre compacte ancrée à l'icône de la zone de
   notification, ouverte au clic, masquée à la perte de focus.
3. **Zone de notification** : icône NEXUS, menu contextuel (ouvrir, panneau
   rapide, widgets, quitter), état de connexion.

Chaque widget flottant ne charge que son bundle minimal et ses données. Il ne
duplique ni la base ni la connexion MQTT.

---

## 13. Performance et consommation

### 13.1 Objectifs mesurés (pas des garanties)

À valider sur la machine cible :

- démarrage à froid : objectif < 3 s jusqu'à l'interface interactive ;
- mode arrière-plan, fenêtre principale détruite : objectif < 150 Mo de RAM ;
- mode complet avec dashboard : objectif < 300 Mo ;
- CPU au repos : objectif < 1 % ;
- 100 messages MQTT/s : objectif < 5 % CPU ;
- 100 widgets : interactions fluides, rendus limités aux widgets concernés.

Ces chiffres sont des cibles. La page diagnostic affichera les valeurs réelles.

### 13.2 Mesures techniques

- **Une connexion MQTT**, un client.
- **Un seul tick de présence** toutes les 5 secondes pour tous les appareils.
- **Pas de polling** des pages ; abonnement aux événements.
- **IPC groupé** : les valeurs live sont envoyées par lots de 100 ms maximum.
- **Sélecteurs Zustand** et `useSyncExternalStore` avec égalité personnalisée.
- **Widgets mémoïsés**, grille non interactive hors mode édition.
- **Chargement paresseux** des routes et des pages lourdes.
- **Bundle widget séparé**.
- **Historique décimé** avant envoi au renderer (max 500 points par graphique).
- **SQLite** : WAL, index, transactions groupées, rétention.
- **Fenêtre principale détruite** en mode léger, recréée à la demande.
- **Aucune animation permanente**, respect de `prefers-reduced-motion`.

### 13.3 Modes de fonctionnement

| Mode                | Fenêtre principale          | Services                          | Widgets      | Notifications |
| ------------------- | --------------------------- | --------------------------------- | ------------ | ------------- |
| Complet             | Ouverte                     | Tous                              | Selon config | Oui           |
| Arrière-plan rapide | Masquée (mémoire conservée) | Tous                              | Selon config | Oui           |
| Léger               | Détruite                    | MQTT, automatisations, historique | Selon config | Oui           |

Le mode est choisi dans les paramètres. Le comportement à la fermeture
(réduire / quitter) est configurable.

### 13.4 Diagnostic réel

La page diagnostic affichera :

- RAM par processus via `app.getAppMetrics()` ;
- CPU via `app.getAppMetrics()` ;
- nombre de connexions MQTT et état ;
- messages MQTT reçus/émis, octets, erreurs ;
- taille réelle du fichier SQLite ;
- nombre de projets actifs ;
- nombre d'appareils en ligne ;
- nombre de widgets actifs ;
- uptime de l'application et du broker ;
- dernières erreurs journalisées.

Aucune statistique simulée. Si une mesure n'est pas disponible, elle est
affichée comme indisponible.

---

## 14. Expérience utilisateur

### 14.1 Navigation

- Accueil : résumé de l'état, appareils en ligne, alertes récentes.
- Tableau de bord : grille personnalisable.
- Mes projets : liste, filtres, création.
- Appareils : inventaire, état, dernière communication.
- Widgets : bibliothèque et création.
- Types de projets : modèles intégrés et personnalisés.
- Automatisations : règles et journal.
- Historique : mesures, graphiques, export.
- Paramètres : thème, accent, broker, démarrage, rétention, sauvegarde.
- Diagnostic : mesures réelles.

### 14.2 États visuels

Chaque appareil et connexion utilise un état explicite, avec couleur **et**
libellé (accessibilité) :

- `online` : connecté ;
- `stale` : silencieux, données peut-être obsolètes ;
- `offline` : déconnecté ;
- `connecting` : connexion en cours ;
- `error` : erreur ;
- `unknown` : jamais contacté.

### 14.3 Thèmes

- Sombre par défaut, clair disponible, option « suivre Windows ».
- Accent personnalisable (cyan par défaut).
- Variables CSS pour toutes les surfaces, bordures, textes et accents.
- Contraste vérifié, focus clavier visible, navigation accessible.
- Le logo et les icônes existants sont utilisés selon la variante adaptée.

---

## 15. Sauvegarde et maintenance

- Sauvegarde manuelle complète et sauvegarde planifiée optionnelle.
- Export CSV des historiques.
- Export/import JSON d'un projet ou d'un type de projet.
- Restauration après réinstallation : dossier de données conservé par
  l'installateur, ou sauvegarde restaurée manuellement.
- Journal technique rotatif (`electron-log`), exportable pour diagnostic.
- Nettoyage automatique des données expirées.
- Vérification d'intégrité SQLite au démarrage (rapide) et lors des sauvegardes.
- Migration de schéma automatique et irréversible uniquement après sauvegarde.

---

## 16. Stratégie de tests

### 16.1 Tests unitaires

- Parseur et routeur de topics.
- Schémas Zod (télémétrie, commandes, widgets, types de projets).
- Calcul des agrégats et décimation des graphiques.
- Machine à états de présence.
- Moteur de règles (seuils, hystérésis, cooldown).
- Formatage des unités et des dates.

### 16.2 Tests d'intégration

- SQLite en mémoire (`:memory:`) : migrations, repositories, rétention.
- Client MQTT simulé : connexion, perte, reconnexion, abonnement, ACK.
- Broker Mosquitto local + appareil simulé (script Node ou Python).
- IPC : validation, rejet des entrées invalides, isolation.

### 16.3 Tests de bout en bout

- Playwright + Electron : création d'un projet, ajout d'un appareil, dashboard.
- Scénario station météo : données simulées, graphique, alerte.
- Redémarrage de l'application : persistance des projets et dispositions.
- Mode arrière-plan : réouverture, widgets, notifications.

### 16.4 Tests de charge et de stabilité

- 10 appareils × 1 message/s pendant 1 heure.
- 100 widgets sur un dashboard.
- Coupure du broker, redémarrage, perte de réseau.
- Veille/reprise Windows.
- Mesure RAM/CPU réelle avant/après optimisation.

---

## 17. Risques techniques et parades

| Risque                                               | Impact                         | Parade                                                                                                             |
| ---------------------------------------------------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| Module SQLite natif incompatible avec l'ABI Electron | Bloquant                       | **Résolu** : `node:sqlite` intégré à Electron 45 (Node 24.23), vérifié avant l'implémentation ; aucun module natif |
| Mosquitto absent ou port occupé                      | Bloquant MQTT                  | Détection, assistant d'installation, broker externe, changement de port                                            |
| Pare-feu Windows bloque les ESP32                    | Appareils injoignables         | Diagnostic réseau, instructions claires, règle entrante limitée au réseau privé (action utilisateur)               |
| Notifications Windows invisibles en dev              | Fausse impression de bug       | Test systématique dans l'app packagée, AppUserModelID correct                                                      |
| Widgets « bureau » impossibles nativement            | Écart avec l'attendu           | Fenêtres flottantes + panneau tray, limites expliquées                                                             |
| MQTT en clair sur le LAN                             | Fuite de données locales       | Auth + ACL, broker non exposé, TLS optionnel                                                                       |
| Croissance SQLite                                    | Disque/RAM                     | Rétention, agrégats, flushing, vacuum incrémental                                                                  |
| Re-rendus React avec beaucoup de widgets             | Lenteur                        | Sélecteurs, mémoïsation, lots IPC, décimation                                                                      |
| mDNS peu fiable sous Windows                         | Découverte incomplète          | Ajout manuel, diagnostic, fallback IP                                                                              |
| Provisionnement des identifiants ESP32               | Complexité utilisateur         | Identifiants par appareil + procédure claire, QR code plus tard                                                    |
| SmartScreen / signature de code                      | Avertissement à l'installation | Documenter ; signature optionnelle selon budget                                                                    |
| Veille/reprise Windows                               | Connexions mortes              | Écoute `powerMonitor`, reconnexion, resynchronisation                                                              |
| Horloge ESP32 incorrecte                             | Historique faux                | Détection de dérive, utilisation de l'heure de réception en secours                                                |
| Compatibilité ascendante du protocole                | Appareils cassés               | Préfixe `v1`, version de schéma, migrations                                                                        |
| Multi-instance                                       | Conflits de base/port          | Verrou d'instance unique                                                                                           |

---

## 18. Plan de développement

Le détail et les critères d'acceptation sont dans `docs/ROADMAP.md`.

| Phase | Contenu                                                                | Résultat attendu                              |
| ----- | ---------------------------------------------------------------------- | --------------------------------------------- |
| 0     | Audit, identité, architecture                                          | Ce document + ressources organisées           |
| 1     | Validation de l'architecture                                           | Décisions verrouillées                        |
| 2     | Socle Electron/React/TS/Tailwind, thèmes, tray, réglages, SQLite, logs | Application lançable et navigable             |
| 3     | Projets, appareils, types, fiches, persistance                         | CRUD complet                                  |
| 4     | Mosquitto, gestionnaire MQTT central, simulateur                       | Connexion et présence fiables                 |
| 5     | Station météo de bout en bout                                          | Premier projet réel + historique + graphiques |
| 6     | Tableaux de bord                                                       | Grille, placement, sauvegarde                 |
| 7     | Créateur de widgets                                                    | Widgets déclaratifs complets                  |
| 8     | Types de projets personnalisés                                         | Création sans code                            |
| 9     | Automatisations, notifications, rétention, export                      | Règles locales                                |
| 10    | Widgets Windows, panneau rapide                                        | Fenêtres flottantes                           |
| 11    | Tests, charge, optimisation                                            | Stabilité mesurée                             |
| 12    | Installateur, autostart, désinstallation, documentation                | Version Windows distribuable                  |

**Priorité absolue :** le socle + la station météo (phases 2 à 5) avant les
fonctionnalités avancées. Les widgets et automatisations viendront ensuite, sur
une base validée.

---

## 19. Décisions — état

1. **Outillage — validé et installé.** Node.js LTS 26.14.0, npm 11.21.3, Git
   2.56.1 et Mosquitto 2.1.4 sont présents. Mosquitto tourne comme service
   Windows et écoute pour l'instant uniquement sur `127.0.0.1:1883`.
2. **Broker** : Mosquitto géré par NEXUS en processus enfant (recommandé) ou
   service Windows indépendant. **Décision retenue par défaut : processus enfant
   avec surveillance.** Le service Windows actuel sera remplacé ou désactivé à la
   phase 4 après validation.
3. **Sécurité MQTT de départ** : mot de passe + ACL par appareil, sans TLS dans
   un premier temps (recommandé), ou TLS dès la phase 4. **Retenu par défaut :
   mot de passe + ACL, TLS ensuite.**
4. **Langue** : interface française uniquement au départ, avec architecture
   prête pour l'anglais, ou bilinguisme immédiat. **Retenu par défaut : français,
   textes centralisés pour l'i18n.**
5. **Modèle projet/appareil** : un projet peut contenir plusieurs appareils
   (recommandé), ou relation stricte un projet = un appareil. **Retenu par
   défaut : projet multi-appareils.**
6. **Namespace MQTT** : `nexus/v1/<deviceId>/...` (recommandé) ou
   `nexus/<deviceId>/...`. **Retenu par défaut : `nexus/v1/...`.**
7. **Widgets Windows** : fenêtres flottantes + panneau tray, sans intégration
   native au bureau Windows 11 (limite technique). **Retenu par défaut.**

Les points 2 à 7 restent révisables avant leur phase respective. Les phases 2
et 3 sont implémentées : Electron + React + TypeScript strict + Tailwind,
preload sécurisé, IPC validé, SQLite, thèmes, tray, réglages, diagnostics, ainsi
que le registre de types, les projets et les appareils avec import/export JSON.
