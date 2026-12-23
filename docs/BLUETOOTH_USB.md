# Govee H613D et diagnostic Arduino Nano

Les deux liaisons fonctionnent localement sous Windows x64. Aucun compte Govee, Wi-Fi ou abonnement n'est nécessaire. Quitter entièrement toute autre instance NEXUS, y compris dans la zone de notification, avant de lancer la version locale.

## Bluetooth

1. Alimenter le bandeau H613D. Activer le Bluetooth du PC. Fermer Govee Home si le téléphone occupe la liaison.
2. Dans **Govee**, cliquer sur **Rechercher**. La recherche active dure 6,5 secondes et filtre les noms contenant H613D. Vérifier les derniers chiffres de l'adresse si plusieurs bandeaux sont présents.
3. Choisir **Connecter**. Le badge devient vert après ouverture du service GATT et vérification de la caractéristique d'écriture. La demande de connexion mémorise l'adresse dans SQLite.
4. Essayer **Allumer**, une couleur rouge puis **Appliquer la couleur**, un niveau de 30 % puis **Appliquer le niveau**, et **Éteindre**. Observer chaque résultat sur le bandeau. Le statut de transmission rapporte le résultat Windows, sans lecture de l'état lumineux. Les valeurs initiales des sélecteurs sont des propositions.
5. Pour vérifier le rétablissement, couper puis rétablir l'alimentation du bandeau pendant que NEXUS reste ouvert. Les délais de reconnexion augmentent progressivement jusqu'à 60 secondes. Après une relance de Windows, effectuer une nouvelle recherche si Windows ne connaît plus l'adresse. **Déconnecter** suspend la reconnexion, **Oublier** retire l'adresse enregistrée.
6. Dans **Tableau de bord**, choisir **Modifier**, ajouter **Govee H613D**, sélectionner le bandeau mémorisé et choisir un titre. Enregistrer la grille puis utiliser le widget. Un bandeau oublié doit être mémorisé de nouveau ou réaffecté.

Le modèle est référencé dans la [liste de compatibilité](https://github.com/homebridge-plugins/homebridge-govee/wiki/Supported-Devices). Les paramètres sont vérifiables dans les [capacités par modèle](https://github.com/homebridge-plugins/homebridge-govee/blob/latest/lib/utils/device-capabilities.js) et le [protocole BLE](https://github.com/homebridge-plugins/homebridge-govee/blob/latest/lib/utils/ble-protocol.js). Projet sous licence MIT, consulté comme référence, sans intégration de son code. Service 1910 et écriture 2B11 dans la base UUID Govee. Trames de 20 octets, préfixes hexadécimaux 33 01 pour l'alimentation, 33 04 pour le niveau de 1 à 100 et 33 05 0D pour RGB, remplissage nul et XOR final.

## Téléverser sur le Nano

1. Brancher la carte avec un câble USB de données. Repérer le COM qui apparaît au branchement. Un port Bluetooth virtuel peut aussi être nommé COM.
2. Ouvrir [NexusNano.ino](../arduino/NexusNano/NexusNano.ino) dans Arduino IDE. Sélectionner **Outils → Type de carte → Arduino AVR Boards → Arduino Nano**, puis **ATmega328P** et le port observé. Pour un Nano classique plus ancien, essayer **ATmega328P (Old Bootloader)** si le téléversement échoue à la synchronisation.
3. Déconnecter ce port dans NEXUS et fermer les autres logiciels série. Cliquer sur **Téléverser**. Le programme remplace celui de la carte. Conserver le projet précédent si nécessaire.
4. Fermer le moniteur et le traceur Arduino IDE. Dans **USB · Arduino**, cliquer sur **Actualiser**, sélectionner le COM et **115200** bauds. Cocher la reconnexion si souhaité. Cliquer sur **Connecter**.
5. Attendre la fin de la réinitialisation. Vérifier la réponse NEXUS 1 LED puis STATE dans le moniteur. Tester PING et attendre PONG. Essayer Allumer, Éteindre, Inverser, Clignoter et Lire l’état. Le clignotement change le niveau toutes les 500 ms et PING reste disponible. ON, OFF et TOGGLE arrêtent le clignotement. La lecture numérique du niveau de sortie ne détecte pas une diode défectueuse.
6. Envoyer TEST pour vérifier ERR UNKNOWN. Débrancher et rebrancher la carte sur le même port pour tester la reconnexion. Si Windows change le COM, déconnecter l'ancien et sélectionner le nouveau. Répéter avec un autre COM pour ouvrir plusieurs moniteurs. Les sessions de diagnostic sont temporaires et ne créent aucun projet.

## Protocole série v1 et extensions

ASCII, 8N1, lignes de 63 caractères maximum terminées par LF, CR ignoré. NEXUS attend 2,2 secondes après ouverture puis envoie HELLO NEXUS 1. Une carte sans identification valide est fermée après 6,5 secondes. Un port occupé doit être libéré, y compris s'il est déjà associé à un projet série NEXUS. Les commandes de diagnostic attendent une réponse sous 3,5 secondes.

| Envoi | Réponse |
| --- | --- |
| HELLO NEXUS 1 | NEXUS 1 LED puis STATE niveau clignotement |
| ON, OFF, TOGGLE, BLINK | ACK suivi du nom de commande puis STATE |
| STATUS | STATE niveau clignotement |
| PING | PONG |
| Autre | ERR UNKNOWN ou ERR INVALID |

Les deux valeurs STATE valent 0 ou 1. Un futur macropad répondra NEXUS 1 MACROPAD 12 pour douze touches, puis enverra KEY 0 DOWN et KEY 0 UP pour la première touche. Numérotation à partir de zéro sur le fil. L'écran montre la dernière transition et les trames. Les profils permettent de préparer 1 à 128 touches, icônes et suites d'actions pour l'appui et le relâchement. Enregistrer sous un nom distinct pour conserver plusieurs profils. Les réglages JSON contiennent les profils et les liaisons de widgets. La sauvegarde SQLite complète conserve aussi les adresses BLE mémorisées. L'import JSON remplace les réglages et tableaux de bord existants.

Le Nano classique reste un périphérique série. La résolution des actions Windows, les commandes d'appareils depuis les touches, la sélection automatique d'un profil et l'adaptateur HID sont prévus pour une étape ultérieure. Aucun texte série n'est exécuté. Un futur adaptateur HID pourra produire les mêmes événements de touche. Les états et capacités BLE et USB transitent par LocalLinks, les schémas partagés et une API IPC validée. Les projets série JSON, MQTT et WLED conservent leurs protocoles respectifs.

## Compilation Windows

Aucun paquet npm ajouté. La liaison série réutilise serialport 13 (MIT). Le petit processus Bluetooth utilise les API WinRT et le compilateur .NET Framework de Windows. Le développement nécessite Windows x64 avec les métadonnées WinRT et le compilateur Framework 4.x. Les scripts npm run dev et npm run build compilent automatiquement cet auxiliaire. npm run build:local produit le dossier autonome complet, avec resources/NexusBle.exe. Ne pas déplacer NEXUS.exe seul.

Pour les tests sans matériel, lancer npm test. Après compilation, npm run test:e2e:packaged -- --ble tente une vraie connexion au premier H613D détecté dans un profil temporaire, puis le déconnecte sans commande lumineuse. Omettre --ble en l'absence de bandeau.
