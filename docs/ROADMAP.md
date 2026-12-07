# NEXUS — Feuille de route de développement

> **Statut : Phase 5 en cours.** La phase 4 est terminée ; les mesures MQTT,
> leur historique local et les premiers graphiques météo sont implémentés.
> Les critères d'acceptation ci-dessous servent de contrat pour chaque étape.

---

## Définition de « terminé »

Une phase n'est considérée terminée que si :

- le code compile en TypeScript strict ;
- les tests prévus passent ;
- les vérifications manuelles listées sont effectuées ;
- aucune régression des fonctionnalités précédentes n'est constatée ;
- la documentation concernée est mise à jour ;
- les mesures de performance sont relevées lorsqu'elles s'appliquent ;
- aucun secret n'est présent dans le dépôt ou les journaux.

---

## Phase 0 — Audit et fondations documentaires

**Statut : terminée.**

- [x] Extraction et inventaire des ressources graphiques.
- [x] Analyse de la palette, des formats et des variantes.
- [x] Audit de l'environnement (Node, Git, Mosquitto absents).
- [x] Architecture technique.
- [x] Spécification du protocole MQTT.
- [x] Charte d'utilisation de l'identité visuelle.
- [x] Feuille de route.

**Livrables :** `docs/ARCHITECTURE.md`, `docs/MQTT_PROTOCOL.md`,
`docs/BRANDING.md`, `docs/ROADMAP.md`, `README.md`, `.gitignore`.

---

## Phase 1 — Validation

**Statut : outillage validé et installé.** Les décisions 2 à 7 sont retenues par
défaut et restent révisables avant leur phase respective.

- [x] Installation de Node.js LTS, Git et Mosquitto.
- [ ] Broker géré par NEXUS ou service Windows externe — retenu : processus
      enfant supervisé.
- [ ] Authentification MQTT + ACL sans TLS au départ, ou TLS immédiat — retenu :
      mot de passe + ACL, TLS ensuite.
- [ ] Langue française seule ou bilinguisme — retenu : français, structure i18n
      prête.
- [ ] Projet multi-appareils ou projet = appareil — retenu : projet
      multi-appareils.
- [ ] Namespace `nexus/v1/<deviceId>` ou `nexus/<deviceId>` — retenu :
      `nexus/v1/...`.
- [ ] Widgets flottants + panneau tray — retenu, limite native Windows 11
      expliquée dans l'interface.

**Critère de sortie :** décisions consignées, aucune ambiguïté bloquante.

---

## Phase 2 — Socle applicatif

**Statut : terminée.** Application NEXUS lançable, navigable, thémée et
sécurisée, sans fonctionnalité métier complète.

### Tâches

- [x] Initialiser le dépôt Git et le projet `package.json`.
- [x] Configurer Electron, React, TypeScript strict, `electron-vite`,
      Tailwind CSS, ESLint et Prettier.
- [x] Configurer `electron-builder` avec l'icône existante.
- [x] Mettre en place la fenêtre principale et le tray ; les paramètres sont une
      page dédiée, pas une seconde fenêtre.
- [x] Verrou d'instance unique, comportement à la fermeture, démarrage auto.
- [x] Intégrer les polices système et les variables de thème.
- [x] Intégrer le logo et les icônes existants.
- [x] Créer le layout : barre latérale, barre de titre, zone de contenu.
- [x] Créer les routes du socle : Tableau de bord, Projets, Appareils,
      Diagnostics, Paramètres. Les sections Widgets, Types de projets,
      Automatisations et Historique arrivent avec leurs phases.
- [x] Mettre en place les thèmes sombre, clair et « suivre Windows ».
- [x] Créer le preload sécurisé et le client IPC typé.
- [x] Créer la base SQLite, les migrations et le repository de réglages.
- [x] Mettre en place `electron-log` avec rotation.
- [x] Créer la page Paramètres : thème, accent, démarrage, comportement tray.
- [x] Créer la page Diagnostic avec les premières mesures réelles (RAM, CPU,
      uptime, version).
- [x] Créer un composant d'état vide et un composant d'erreur réutilisables.
- [x] Vérifier la CSP et les protections Electron.

**Vérifié le 5 décembre 2026 :** `typecheck`, `lint`, 11 tests unitaires et build
de production passent ; l'application démarre réellement sous Windows 11, la
navigation et la bascule de thème fonctionnent, le logo se charge, aucun
débordement horizontal, aucun accès Node.js exposé au renderer, CSP stricte en
production.

### Critères d'acceptation

- L'application démarre sous Windows 11 et s'ouvre en moins de 3 secondes
  (objectif mesuré, pas garanti).
- La navigation fonctionne dans toutes les sections.
- Le thème clair/sombre se bascule sans redémarrage et persiste.
- Le tray ouvre/ferme la fenêtre et permet de quitter.
- Le démarrage automatique peut être activé/désactivé.
- La base SQLite est créée dans le dossier utilisateur, avec WAL.
- Les réglages survivent à un redémarrage.
- Aucun accès Node.js n'est exposé au renderer.
- `npm run typecheck`, `npm run lint` et `npm run test` passent.
- Aucun secret dans le dépôt.

---

## Phase 3 - Projets et appareils

**Statut : terminée.** Gestion locale complète des projets et appareils, sans MQTT.

### Tâches

- [x] Registre de types de projets intégrés (les types personnalisés arrivent en
      phase 8).
- [x] CRUD projets : créer, modifier, supprimer. L'archivage est reporté à la
      phase d'historique.
- [x] CRUD appareils : ajouter, modifier, associer à un projet, supprimer.
- [x] Fiche projet avec description, type, dates, appareils et capacités du
      modèle.
- [x] Fiche appareil avec identifiant MQTT, réseau, modèle, firmware et état
      explicite (« Inconnu » tant que MQTT n'est pas connecté).
- [x] Validation Zod de toutes les entrées IPC.
- [x] Persistance SQLite et migrations versionnées (`schema_migrations`).
- [x] Page liste avec recherche, filtre par projet et états vides.
- [x] Formulaire de création avec choix du type et de l'icône.
- [x] Suppression avec confirmation et conséquences expliquées.
- [x] Import/export JSON d'un projet avec ses appareils (dialogue natif).
- [x] Tests unitaires des schémas, du catalogue et des migrations.
- [x] Tests d'intégration SQLite en mémoire (contraintes et `ON DELETE SET
NULL`).

### Critères d'acceptation

- Créer une station météo, la modifier, la retrouver après redémarrage.
- Ajouter deux appareils à un projet.
- Supprimer un projet sans laisser d'enregistrements orphelins.
- Les données invalides sont refusées avec un message clair.
- Aucune donnée inventée n'est affichée.
- Les tests passent.

**Vérifié le 5 décembre 2026 :** typecheck, lint, 29 tests et build passent. Un
test de bout en bout par le protocole DevTools a validé la création, la mise à
jour, les conflits d'identifiant MQTT, la validation d'IP, le détail de projet,
la navigation et le nettoyage via l'API IPC réelle. Le parcours de création par
les formulaires (projet puis appareil) a également été validé dans l'interface.

---

## Phase 4 — Gestionnaire MQTT central et broker

**Objectif :** connecter NEXUS à Mosquitto et valider le contrat avec un
simulateur, avant tout ESP32.

**Statut : terminée.** Les vérifications locales couvrent le broker, les ACL,
les flux simulés, les commandes, les configurations versionnées, le LWT, la
reconnexion, les garde-fous et la découverte mDNS.

### Tâches

- [x] Assistant de détection/configuration de Mosquitto dans Diagnostics.
- [x] Génération de la configuration, du fichier `passwd` et des ACL.
- [x] `BrokerSupervisor` : démarrage/arrêt, détection de port occupé et cinq reprises progressives.
- [x] `MqttManager` : connexion unique, reconnexion, états, compteurs.
- [x] Abonnements de base par wildcards.
- [x] Routage des cinq topics principaux et des échanges photo MQTT.
- [x] Validation Zod des payloads et garde-fous de taille, profondeur et débit.
- [x] Présence : LWT, `lastSeen`, états stale/offline, tick unique.
- [x] Commandes : UUID, QoS 1, ACK, timeout, deux tentatives et trace sans arguments.
- [x] Configuration désirée/appliquée : JSON borné, révision persistée, publication QoS 1 retenue, republication à la reconnexion, interface et rapprochement des révisions confirmées.
- [x] Simulateur ESP32 Node avec télémétrie, LWT, commandes et configuration.
- [x] Journalisation MQTT sans identifiants ni payloads.
- [x] Page Diagnostic MQTT : état, messages, erreurs, abonnements et dernier message.
- [x] Tests unitaires des schémas MQTT.
- [x] Contrôle d’intégration Mosquitto : authentification, ACL, télémétrie, commande/ACK, configuration désirée/appliquée, LWT et reconnexion après redémarrage du broker.
- [x] Tests unitaires runtime du rejet JSON invalide/trop volumineux et de la limite de 20 messages/s/appareil.
- [x] Garde-fous vérifiés sur le routage de `MqttManager` ; le contrôle Mosquitto valide les échanges de protocole et la reconnexion.
- [x] Compte MQTT partagé pour les ESP32, avec ACL `pattern readwrite nexus/v1/%c/#` et affichage/copie dans Diagnostics.
- [x] Enregistrement automatique d’un appareil autorisé dès sa première publication, sans projet obligatoire.
- [x] Découverte mDNS `_nexus._tcp` et association d’un candidat à un projet, devenue optionnelle.
- [x] Test local d’annonce et découverte d’un service `_nexus._tcp` simulé.

### Critères d'acceptation

- Le broker démarre et s'arrête avec NEXUS.
- Un appareil simulé apparaît en ligne en moins de 2 secondes.
- Une déconnexion brutale passe l'appareil hors ligne via LWT.
- Une perte de broker est détectée et la reconnexion aboutit.
- Une commande reçoit un ACK et est journalisée.
- Une commande sans ACK échoue proprement après timeout.
- Les messages invalides sont rejetés sans crash.
- Les six abonnements de base sont visibles dans le diagnostic.
- Aucune connexion MQTT n'est créée dans le renderer.

---

## Phase 5 - Station meteo de bout en bout

**Objectif :** premier projet reel validant toute l'architecture.

**Statut : terminée.** Les mesures réelles ESP32 remontent dans NEXUS,
l'historique/les graphiques fonctionnent, les commandes/config MQTT sont
opérationnelles, les alertes de seuil NEXUS sont persistées et le branchement est
documenté. Les automatisations complètes restent en phase 9.

### Taches

- [x] Type de projet `weather-station` integre au catalogue.
- [x] Type `photo-frame` pour le cadre ESP32-S3, avec etat, telemetrie et commandes declarees.
- [x] Metriques declarees : temperature, humidite, pression, luminosite (selon capteurs).
- [x] Valeurs recues et heure de derniere mesure affichees dans la fiche projet ; etat du capteur visible dans la liste des appareils.
- [x] Reglages meteo : intervalle de mesure et corrections temperature/humidite ; topics fixes versionnes par le protocole.
- [x] Commandes simulees : intervalle et redemarrage avec ACK ; les reglages persistants passent par `config`.
- [x] Calibration/reglages : intervalle MQTT, topic/serveur NTFY et seuils exposes via config MQTT (firmware station meteo) ; calibration capteur avancee a completer selon besoin materiel.
- [x] Historique SQLite avec agregation par minute, cinq minutes ou trente minutes selon la periode.
- [x] Graphiques SVG natifs pour temperature et humidite, avec periodes 6 h, 24 h et 7 j.
- [x] Selection 6 h / 24 h / 7 j, agregation des points selon la periode et unites par metrique.
- [x] Fiche appareil dediee accessible depuis le tableau de bord et la liste : mesures en direct, commandes, configuration persistante et historique.
- [x] Gestion des photos de la carte SD du cadre (apercu, telechargement, envoi et suppression) sans passer par un projet.
- [x] Alertes NEXUS de base (seuils) : regles persistantes, evaluation a chaque telemetrie MQTT/serie, evenements actifs/resolus (socle du moteur d'automatisations de la phase 9 ; le firmware station conserve ses alertes NTFY locales). Notifications telephone NTFY configurables dans Parametres.
- [x] Simulateur Node publiant la temperature et l'humidite selon le protocole NEXUS.
- [x] Copie de firmware du cadre photo avec Wi-Fi AP + station, MQTT, presence, telemetrie et commandes NEXUS.
- [x] Premier ESP32 reel (cadre photo) connecte au compte partage et reconnu automatiquement.
- [x] Test de la station meteo avec ESP32 reel (telemetrie MQTT NEXUS validee, commandes/config testables).
- [x] Documentation de branchement et de configuration (`docs/STATION_METEO.md`).

### Criteres d'acceptation

- Les donnees reelles (ou simulees) s'affichent en temps reel.
- L'historique survit a un redemarrage.
- Les graphiques restent fluides avec 7 jours de donnees.
- Une coupure d'alimentation de l'ESP32 est visible dans l'etat.
- La reconnexion de l'ESP32 retablit les donnees sans action manuelle.
- Aucune valeur n'est affichee si elle n'a pas ete recue.

## Phase 6 - Tableaux de bord

**Objectif :** grille personnalisable, plusieurs tableaux, persistance.

**Statut : terminée.** Grille 12 colonnes, widgets de base, persistance
SQLite/IPC et édition explicite opérationnels. Les tests couvrent la persistance
et le rendu des widgets ; les widgets métier avancés viendront avec la phase 7
(créateur de widgets).

### Taches

- [x] Grille 12 colonnes avec `react-grid-layout`.
- [x] Mode edition explicite : deplacer, redimensionner, supprimer.
- [x] Ajout de widgets depuis une bibliotheque (widgets de base).
- [x] Plusieurs tableaux de bord, tableau par defaut.
- [x] Association d'un tableau a un projet.
- [x] Sauvegarde debounced des dispositions.
- [x] Widgets memoises et selecteurs cibles.
- [x] Etats vides, annulation des modifications, confirmation.
- [x] Tests de persistance et de rendu des widgets (`tests/dashboards.test.ts`, `tests/dashboard-widgets.test.tsx`).

### Criteres d'acceptation

- Creer deux tableaux, y placer des widgets, redemarrer, retrouver les dispositions.
- Deplacer et redimensionner sans casser les autres widgets.
- La grille n'est pas editable hors mode edition.
- 50 widgets restent utilisables (mesure reelle a faire en phase 11).
- Aucun re-rendu global a chaque valeur (a mesurer en phase 11).
---

## Phase 7 — Créateur de widgets

**Objectif :** créer des widgets déclaratifs sans code.

**Statut : terminée.** Registre fermé de dix composants, configuration JSON
validée par Zod, éditeur visuel avec aperçu en direct, duplication et réutilisation
opérationnels. Aucun script utilisateur n'est chargé : seuls les composants du
registre et les URL d'image http(s) sans identifiants sont acceptés.

### Tâches

- [x] Registre fermé de composants de widgets.
- [x] Schémas Zod par type de widget.
- [x] Éditeur visuel : type, source de données, format, style, seuils.
- [x] Aperçu en direct.
- [x] Liaison à une métrique d'appareil ou à une valeur interne.
- [x] Boutons de commande avec confirmation et retour d'état.
- [x] Graphiques, jauges, indicateurs, tableaux, images.
- [x] Validation stricte des styles et des images.
- [x] Duplication, suppression, réutilisation.
- [x] Tests de validation et de rendu (`tests/widget-schema.test.ts`,
      `tests/dashboard-widgets.test.tsx`).

### Critères d'acceptation

- Créer un widget température complet sans écrire de code.
- Un widget invalide est refusé avec un message précis.
- Aucun JavaScript utilisateur n'est exécuté.
- Un widget se met à jour uniquement quand sa donnée change.
- Les widgets fonctionnent dans les deux thèmes.

---

## Phase 8 — Types de projets personnalisés

**Objectif :** ajouter des modèles sans modifier le cœur.

### Tâches

- [ ] Définition JSON versionnée d'un type.
- [ ] Éditeur de type : métriques, commandes, réglages, topics, widgets.
- [ ] Page générique pilotée par le schéma.
- [ ] Validation et prévisualisation.
- [ ] Import/export d'un type.
- [ ] Types intégrés non modifiables, mais duplicables.
- [ ] Tests avec un type personnalisé complet.

### Critères d'acceptation

- Créer un type « capteur de luminosité » et un projet associé sans toucher au code.
- Les métriques, commandes et réglages s'affichent correctement.
- Un type invalide est refusé.
- Les types intégrés restent intacts.

---

## Phase 9 — Historique, automatisations et notifications

**Objectif :** exploiter les données et agir localement.

### Tâches

- [ ] Rétention configurable et job de maintenance.
- [ ] Agrégats 1 minute et 1 heure.
- [ ] Export CSV en streaming.
- [ ] Sauvegarde/restauration complète.
- [ ] Moteur de règles : seuils, états, horaires.
- [ ] Hystérésis et cooldown.
- [ ] Actions : notification, commande, activation de widget.
- [ ] Notifications Windows et historique.
- [ ] Journal des exécutions.
- [ ] Tests de charge et de rétention.

### Critères d'acceptation

- Une règle de température déclenche une notification unique dans la fenêtre de
  cooldown.
- Les données expirées sont supprimées.
- Une sauvegarde restaure projets, widgets, dispositions et historiques.
- L'export CSV s'ouvre correctement dans un tableur.
- Le moteur ne bloque pas MQTT.

---

## Phase 10 — Widgets Windows et panneau rapide

**Objectif :** afficher des widgets hors de la fenêtre principale.

### Tâches

- [ ] Bundle `widget.html` séparé.
- [ ] Fenêtres flottantes sans cadre, déplaçables, redimensionnables.
- [ ] Position/taille/opacité persistées.
- [ ] Option toujours au premier plan.
- [ ] Mode édition et verrouillage.
- [ ] Panneau rapide ancré au tray.
- [ ] Gestion multi-écrans et mise à l'échelle.
- [ ] Limitation de la consommation.
- [ ] Tests de réouverture et de stabilité.

### Critères d'acceptation

- Afficher un widget température sur le bureau.
- Le déplacer, le redimensionner, redémarrer NEXUS, le retrouver.
- Le panneau rapide s'ouvre et se ferme au clic.
- Les widgets continuent de fonctionner fenêtre principale détruite.
- Les limites de l'intégration Windows sont expliquées dans l'interface.

---

## Phase 11 — Tests et optimisation

**Objectif :** valider la stabilité et la consommation réelles.

### Tâches

- [ ] Tests unitaires complets.
- [ ] Tests d'intégration SQLite/MQTT.
- [ ] Tests E2E Playwright.
- [ ] Test 10 appareils × 1 message/s pendant 1 heure.
- [ ] Test 100 widgets.
- [ ] Test coupure réseau, broker, veille/reprise.
- [ ] Profilage RAM/CPU.
- [ ] Optimisation des bundles et des rendus.
- [ ] Vérification des fuites mémoire.
- [ ] Documentation des mesures.

### Critères d'acceptation

- Aucun crash sur la durée de test.
- Les objectifs de performance sont atteints ou les écarts sont documentés.
- La reconnexion est fiable.
- Les mesures affichées dans le diagnostic sont réelles.

---

## Phase 12 — Version Windows distribuable

**Objectif :** installer, désinstaller et maintenir NEXUS proprement.

### Tâches

- [ ] Build de production.
- [ ] Installateur NSIS avec l'icône existante.
- [ ] Raccourci menu Démarrer et bureau (optionnel).
- [ ] Démarrage automatique configurable.
- [ ] Désinstallation propre, conservation des données selon choix.
- [ ] Signature de code (optionnelle, selon budget).
- [ ] Documentation utilisateur.
- [ ] Procédure de sauvegarde/restauration.
- [ ] Stratégie de mise à jour manuelle ou signée.
- [ ] Test sur Windows 10 et Windows 11.

### Critères d'acceptation

- L'installateur fonctionne sur une machine propre.
- L'application démarre, se connecte et conserve ses données.
- La désinstallation ne supprime pas les données sans consentement.
- Les notifications Windows fonctionnent dans la version installée.
- Aucun avertissement de sécurité injustifié (hors SmartScreen si non signé).

---

## Ordre recommandé

```text
Phase 1  → validation
Phase 2  → socle
Phase 3  → projets/appareils
Phase 4  → MQTT
Phase 5  → station météo
Phase 6  → dashboards
Phase 7  → widgets
Phase 8  → types personnalisés
Phase 9  → historique/automatisations
Phase 10 → widgets Windows
Phase 11 → tests/optimisation
Phase 12 → installateur
```

Les phases 6 à 9 peuvent être réordonnées selon les priorités, mais la phase 5
doit rester le premier jalon fonctionnel complet.
