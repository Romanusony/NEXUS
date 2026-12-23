# Rendre un appareil compatible avec NEXUS

## Connexion USB

Dans **Appareils → Ajouter un appareil → USB**, sélectionnez le port COM et le débit configuré dans le firmware. Fermez le moniteur de l’IDE Arduino avant de connecter la carte. NEXUS envoie `HELLO NEXUS 1` après le délai de démarrage de la carte.

Le firmware répond sur la même liaison avec un objet JSON UTF-8 compact par ligne, terminé par LF. La longueur maximale est de 4 096 caractères. Les déclarations historiques `NEXUS 1 LED` et `NEXUS 1 MACROPAD 4` restent acceptées. Si le firmware ne répond pas, le port ouvert apparaît comme appareil USB générique et son moniteur reste utilisable.

```json
{"type":"manifest","schema":1,"id":"controleur-01","name":"Contrôleur atelier","projectType":"controleur","firmware":"1.0.0","sensors":[],"capabilities":["led"],"metrics":[{"id":"led","label":"LED intégrée","unit":""}],"commands":[{"id":"toggle","label":"Inverser la LED"}],"settings":[{"id":"led","label":"État de la LED","kind":"boolean"}],"widgets":[{"kind":"value","metric":"led"}]}
```

- `id` identifie une carte physique de manière stable, indépendamment du port COM. Définissez une valeur distincte par carte.
- `projectType` peut être un identifiant libre. Il ne crée pas de projet NEXUS et n’applique aucun profil prédéfini.
- `sensors` et `capabilities` sont déclaratifs. `metrics` décrit les valeurs et unités que le firmware produit. `commands` désigne les actions sans argument. `settings` expose des valeurs `number`, `boolean` ou `text`.
- `widgets` recommande des mesures. Dans l’éditeur du tableau de bord, choisissez **Mesure USB** puis une mesure de la carte. Les recommandations portent une étoile.
- Les noms de champs identifiants utilisent des lettres ASCII, chiffres, tirets et underscores, sur 48 caractères au plus. Les listes sont facultatives. Limites en version 1 : 16 capteurs et paramètres, 24 capacités, métriques, commandes et suggestions de widgets.

Publiez une mesure seulement après lecture effective du capteur ou modification de l’état matériel. Les valeurs sont des nombres, des booléens, des chaînes ou `null` lorsqu’elles sont indisponibles.

```json
{"type":"telemetry","values":{"led":true}}
```

Le firmware reçoit par exemple les lignes suivantes et doit ignorer les messages inconnus. Validez et bornez aussi les paramètres dans le firmware, avant d’agir sur le matériel.

```json
{"schema":1,"type":"command","id":"toggle"}
{"schema":1,"type":"setting","id":"led","value":false}
```

Pour Arduino Nano, ouvrez [NexusManifest.ino](../arduino/NexusManifest/NexusManifest.ino). Cet exemple lit et pilote la LED intégrée et conserve le manifeste en mémoire programme. Pour ESP32, ouvrez [NexusEsp32Uptime.ino](../arduino/NexusEsp32Uptime/NexusEsp32Uptime.ino). Il publie le temps de fonctionnement mesuré par la carte et expose une commande de remise à zéro du compteur. Adaptez l’identifiant à la carte utilisée. Si votre carte utilise l’USB natif, activez le port série USB dans les options de la carte lorsque nécessaire.

Pour réutiliser le modèle, changez les identifiants et les déclarations, puis associez chaque commande à une fonction locale et publiez les lectures ou états réellement observés. L’exemple reconnaît les lignes compactes produites par NEXUS. Pour un firmware acceptant des JSON arbitraires ou des textes échappés, utilisez un parseur JSON côté firmware.

Le transport Wi-Fi des appareils ESP32 suit le [protocole MQTT NEXUS](MQTT_PROTOCOL.md). Pour une carte qui utilise le Wi-Fi, annoncez les métriques, commandes et widgets dans `capabilities` sur le topic d’état MQTT. La fiche de l’appareil et l’éditeur de widgets utilisent déjà ces déclarations. Le manifeste JSON présenté ici et le sketch d’exemple utilisent le port USB des cartes Arduino et ESP32.

## Icône Windows

L’exécutable, l’installateur et le désinstallateur utilisent le fichier ICO d’origine. La fenêtre utilise le PNG d’origine correspondant. Le raccourci créé par l’installateur pointe vers l’exécutable installé. Si une ancienne icône reste affichée après réinstallation, détachez l’ancien raccourci de la barre des tâches, lancez NEXUS depuis le menu Démarrer, puis épinglez cette instance.
