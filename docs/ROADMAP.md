# NEXUS — Feuille de route de développement

> **Statut : Phase 2 terminée — socle applicatif lançable.**
> Prochaine étape : phase 3 (projets et appareils), puis phase 4 (MQTT).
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

## Phase 3 — Projets et appareils

**Objectif :** gérer le cycle de vie complet des projets et appareils, sans MQTT.

### Tâches

- [ ] Registre de types de projets (intégrés + personnalisés).
- [ ] CRUD projets : créer, modifier, archiver, supprimer.
- [ ] CRUD appareils : ajouter, modifier, associer à un projet, supprimer.
- [ ] Fiche projet avec les champs définis.
- [ ] Fiche appareil avec états et « non disponible » explicite.
- [ ] Validation Zod de toutes les entrées.
- [ ] Persistance SQLite et migrations.
- [ ] Page liste avec recherche, filtres et états vides.
- [ ] Formulaire de création avec choix du type et de l'icône.
- [ ] Suppression avec confirmation et conséquences expliquées.
- [ ] Import/export JSON d'un projet (structure de base).
- [ ] Tests unitaires des repositories et des schémas.
- [ ] Tests d'intégration SQLite en mémoire.

### Critères d'acceptation

- Créer une station météo, la modifier, la retrouver après redémarrage.
- Ajouter deux appareils à un projet.
- Supprimer un projet sans laisser d'enregistrements orphelins.
- Les données invalides sont refusées avec un message clair.
- Aucune donnée inventée n'est affichée.
- Les tests passent.

---

## Phase 4 — Gestionnaire MQTT central et broker

**Objectif :** connecter NEXUS à Mosquitto et valider le contrat avec un
simulateur, avant tout ESP32.

### Tâches

- [ ] Assistant de détection/configuration de Mosquitto.
- [ ] Génération de la configuration, du fichier `passwd` et des ACL.
- [ ] `BrokerSupervisor` : démarrage, arrêt, surveillance, redémarrage.
- [ ] `MqttManager` : connexion unique, reconnexion, états, compteurs.
- [ ] Abonnements de base par wildcards.
- [ ] Routeur de topics et registre de handlers.
- [ ] Validation Zod des payloads.
- [ ] `PresenceService` : LWT, `lastSeen`, stale/offline, tick unique.
- [ ] `CommandService` : UUID, QoS 1, ACK, timeout, tentatives.
- [ ] Gestion de la configuration désirée/appliquée.
- [ ] Simulateur d'appareil (Node ou Python) avec scénarios.
- [ ] Journalisation MQTT avec secrets masqués.
- [ ] Page Diagnostic MQTT : état, messages, erreurs, dernier message.
- [ ] Tests : connexion, perte, reconnexion, message invalide, saturation.

### Critères d'acceptation

- Le broker démarre et s'arrête avec NEXUS.
- Un appareil simulé apparaît en ligne en moins de 2 secondes.
- Une déconnexion brutale passe l'appareil hors ligne via LWT.
- Une perte de broker est détectée et la reconnexion aboutit.
- Une commande reçoit un ACK et est journalisée.
- Une commande sans ACK échoue proprement après timeout.
- Les messages invalides sont rejetés sans crash.
- Les cinq abonnements de base sont visibles dans le diagnostic.
- Aucune connexion MQTT n'est créée dans le renderer.

---

## Phase 5 — Station météo de bout en bout

**Objectif :** premier projet réel validant toute l'architecture.

### Tâches

- [ ] Type de projet `weather-station` intégré.
- [ ] Métriques : température, humidité, pression, luminosité (selon capteurs).
- [ ] Page dédiée : valeurs actuelles, état des capteurs, dernière communication.
- [ ] Configuration : intervalle, offsets, topics.
- [ ] Commandes : intervalle, redémarrage, calibration (selon firmware).
- [ ] Historique SQLite et agrégats.
- [ ] Graphiques Recharts chargés à la demande.
- [ ] Sélection de plage horaire, décimation, unités.
- [ ] Alertes de base (seuils) réutilisant le moteur d'automatisations.
- [ ] Firmware ESP32 de référence (ou simulator si matériel indisponible).
- [ ] Test avec ESP32 réel si disponible.
- [ ] Documentation de branchement et de configuration.

### Critères d'acceptation

- Les données réelles (ou simulées) s'affichent en temps réel.
- L'historique survit à un redémarrage.
- Les graphiques restent fluides avec 7 jours de données.
- Une coupure d'alimentation de l'ESP32 est visible dans l'état.
- La reconnexion de l'ESP32 rétablit les données sans action manuelle.
- Aucune valeur n'est affichée si elle n'a pas été reçue.

---

## Phase 6 — Tableaux de bord

**Objectif :** grille personnalisable, plusieurs tableaux, persistance.

### Tâches

- [ ] Grille 12 colonnes avec `react-grid-layout`.
- [ ] Mode édition explicite : déplacer, redimensionner, supprimer.
- [ ] Ajout de widgets depuis une bibliothèque.
- [ ] Plusieurs tableaux de bord, tableau par défaut.
- [ ] Association d'un tableau à un projet.
- [ ] Sauvegarde débouncée des dispositions.
- [ ] Widgets mémoïsés et sélecteurs ciblés.
- [ ] États vides, annulation des modifications, confirmation.
- [ ] Tests de persistance et de rendu.

### Critères d'acceptation

- Créer deux tableaux, y placer des widgets, redémarrer, retrouver les dispositions.
- Déplacer et redimensionner sans casser les autres widgets.
- La grille n'est pas éditable hors mode édition.
- 50 widgets restent utilisables (mesure réelle).
- Aucun re-rendu global à chaque valeur.

---

## Phase 7 — Créateur de widgets

**Objectif :** créer des widgets déclaratifs sans code.

### Tâches

- [ ] Registre fermé de composants de widgets.
- [ ] Schémas Zod par type de widget.
- [ ] Éditeur visuel : type, source de données, format, style, seuils.
- [ ] Aperçu en direct.
- [ ] Liaison à une métrique d'appareil ou à une valeur interne.
- [ ] Boutons de commande avec confirmation et retour d'état.
- [ ] Graphiques, jauges, indicateurs, tableaux, images.
- [ ] Validation stricte des styles et des images.
- [ ] Duplication, suppression, réutilisation.
- [ ] Tests de validation et de rendu.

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
