# NEXUS 1.6.0-preview.1 — bilan du 24 décembre 2026

**État** — Version Windows x64 prête pour un essai local. La validation sur matériel reste ouverte. Aucun déploiement, aucune installation, aucune copie des données de production. Le dossier candidat 1.5.5 est conservé.

## Démarrage

Double-cliquer sur **Essayer NEXUS.cmd** dans `release\mise-a-jour`. Le script ouvre `preview\dist\win-unpacked\NEXUS.exe`. Garder tout le dossier ensemble. Vérifier la mention **VERSION D’ESSAI**. Le profil `%APPDATA%\NEXUS Preview` démarre vide. Paris est modifiable dans Weather.

Consulter le [guide](../README.md), le [journal des versions](../CHANGELOG.md) et le [protocole des cartes](ATELIER.md). Pour éviter les conflits de ports pendant les essais, quitter l’instance qui utilise déjà le matériel depuis la zone de notification.

## Résultats obtenus

| Contrôle | Résultat et portée |
| --- | --- |
| Tests automatisés | 139 tests réussis dans 26 fichiers, contre 126 avant les changements. Couverture incluant les parseurs, les GPIO, les images ESP32, les graphiques, SQLite, les règles, les erreurs réseau et le contrôle Govee simulé. |
| Compilation | Vérification TypeScript, contrôle ESLint du code et des tests, compilation Electron et production du dossier Windows et de l’installateur NSIS réussis. |
| Tableaux de bord | Les 12 types de widgets ont été redimensionnés. Déplacement, duplication et restauration validés. Les 100 widgets du test de charge ont été rendus en 455 ms lors du dernier essai sur l’exécutable. Aucun chevauchement détecté à 982, 1 280 et 1 600 pixels de large. Trois fenêtres flottantes positionnées. Ce temps dépend du PC. |
| Réseau | Annonce de test mDNS `_nexus._tcp` reçue. Broker Mosquitto local, télémétrie de test, classement MQTT, paramètres et diagnostics contrôlés. |
| Navigation | Ouverture des nouveaux écrans dans la version empaquetée avec profil temporaire. Vérification du plan sauvegardé et du catalogue. |
| Météo | Appels réels pour Paris, neuf points de prévisions, horodatage du radar passé et historique annuel 2025 obtenus. Ouverture des pages Drone et BMX. |
| Remote | Association HTTPS locale, refus de réutilisation et révocation testés. Interface mobile à 390 px avec données et commandes simulées. Aucun iPhone physique utilisé. |
| Détection Windows | Deux ports COM signalés, aucun avec identifiant USB relevé. Une annonce Bluetooth distincte contenant H613D. Cette annonce ne confirme aucune commande. |
| Identité visuelle | Icônes de l’exécutable et de l’installateur extraites et contrôlées avec le N d’origine. |
| Firmware | Contrôles de fichiers par tests et exécution d’esptool depuis les ressources empaquetées. Aucun flashage, aucune écriture GPIO. |

Les premiers essais de la grille ont rencontré des problèmes de synchronisation de la fenêtre masquée et de nettoyage du profil temporaire sous Windows. Le test attend désormais la taille effective et vérifie que la grille tient dans la fenêtre. La dernière exécution complète a réussi.

## À vérifier avant de déplacer la version

- [ ] **Windows** — Vérifier l’icône dans la fenêtre, la barre des tâches et la zone de notification avec le cache de ce PC. Essayer le mode compact, la réception d’une notification et l’option de démarrage. Contrôler le raccourci de bureau lors d’un essai d’installation distinct. L’installateur est non signé.
- [ ] **Govee H613D** — Sur le bandeau choisi, vérifier marche, arrêt, couleurs, fondu et luminosité pendant le déplacement du curseur. Vérifier la reconnexion après une coupure. La détection vise les annonces H613D.
- [ ] **Arduino et ESP32** — Essayer une carte identifiée, la lecture de mesures, la reconnexion, les courbes et l’export. Tester les GPIO uniquement avec un firmware conforme et une sortie prévue pour cet usage. Valider séparément l’affichage d’une station météo et sa comparaison aux prévisions.
- [ ] **Firmware** — Sur une carte de test sauvegardée, vérifier la détection et la compatibilité avec les [conditions USB ou OTA](ATELIER.md). Le flash USB requiert Python 3.13 x64 et une partition factory compatible. L’OTA requiert un serveur adapté sur la carte.
- [ ] **iPhone** — Sur le même réseau privé, vérifier l’empreinte du certificat, l’association par QR, les contrôles tactiles et le refus d’accès après révocation. Remote reste désactivé au départ.
- [ ] **Données** — Avant tout changement de version principale, contrôler les projets, historiques et préférences sur une copie sauvegardée des données réelles. L’essai utilise des profils séparés.

## Limites fonctionnelles

Les appareils inconnus se configurent manuellement. La qualité Wi-Fi et la latence dépendent des données remontées. Le trafic total par équipement reste indisponible. Remote pilote les LED USB reconnues et les Govee compatibles. Le contrôle des autres appareils reste dans l’application Windows.

La carte utilise des points de prévision, des flèches animées et un radar passé. Windy s’ouvre dans le navigateur. Les archives sont des réanalyses externes. Le mode Drone fournit une aide météo et ne donne aucune autorisation de vol. La météo animée légère peut être désactivée. Les adresses précises sont recherchées en France, les villes à l’international. Les services en ligne dépendent du réseau et de leur couverture. Les sources et conditions figurent dans le [guide](../README.md).

## Reproduire les essais

Dans `preview`, exécuter `npm test`, `npm run typecheck`, `npm run mdns:integration`, `npm run test:e2e:packaged` et `node scripts/preview-smoke.mjs --packaged`. Le dernier contrôle utilise Internet. Les journaux du dernier contrôle de la grille, des pages et des tests sont [grid-stable.log](validations/grid-stable.log), [packaged-smoke.log](validations/packaged-smoke.log) et [final-tests.log](validations/final-tests.log). Les journaux des essais intermédiaires sont conservés pour diagnostic.

## Empreintes SHA-256

| Fichier | SHA-256 |
| --- | --- |
| dist/win-unpacked/NEXUS.exe | `7FE04DB4656F7A123541FC0CA46379592C17A187BEA273E5DC60E689A71BBC6D` |
| dist/nexus-1.6.0-preview.1-setup.exe | `C03756DA721E72A632BB6D395FBB3CD71CAD84A6A3E28493AE6043CB9A9E1DDF` |

