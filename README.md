# NEXUS Preview 1.6.0-preview.1

Version locale d’essai Windows x64, issue du projet 1.5.5. Le profil de test est séparé du profil habituel. La version officielle et son candidat restent à leur emplacement.

## Essayer sans installer

1. Dans `release\mise-a-jour`, double-cliquer sur **Essayer NEXUS.cmd** ou ouvrir `preview\dist\win-unpacked\NEXUS.exe`. Garder les fichiers de ce dossier ensemble.
2. Repérer **VERSION D’ESSAI** dans la fenêtre. Le premier lancement utilise un espace vide. Les réglages de cette copie se trouvent dans `%APPDATA%\NEXUS Preview`.
3. Ouvrir **NEXUS Weather**, choisir une ville et tester une heure sur la carte. Ouvrir **Série & GPIO** pour une carte USB. Dans **Appareils**, utiliser **Ajouter un appareil** pour découvrir les autres liaisons.
4. Pour arrêter complètement l’essai, utiliser **Quitter NEXUS Preview** depuis la zone de notification. Une autre instance de NEXUS peut occuper un port COM, le Bluetooth ou le port du broker MQTT.

L’installateur NSIS non signé est dans `dist`. Il n’est pas nécessaire pour l’essai. Aucun déplacement dans les versions validées, aucune publication, aucune migration automatique de la base habituelle. Le démarrage Windows est facultatif dans Paramètres. Le contrôle des mises à jour officielles est suspendu dans cette copie.

## Vérifications conseillées

- **Tableau de bord** permet d’ajouter, déplacer, redimensionner et dupliquer les widgets. La réinitialisation réorganise le brouillon en gardant les widgets et leurs tailles. Enregistrer pour appliquer ou annuler pour revenir à la disposition précédente.
- **Appareils** présente les ports série et les annonces compatibles. Un identifiant de pont USB ne suffit pas à identifier le microcontrôleur. La configuration manuelle reste disponible. La recherche BLE Windows cible le H613D. MQTT écoute les topics NEXUS et la découverte réseau utilise les annonces mDNS NEXUS et WLED.
- **Capteurs & réseau** permet de choisir les sources, la période et l’intervalle d’archivage, de renommer les liaisons USB et Bluetooth, et de saisir un symbole. Les appareils de projet se renomment dans leur fiche. Les statistiques concernent les points visibles, agrégés par intervalle. L’export brut de projet reste disponible dans la fiche appareil.
- **Plan de maison** mémorise les pièces et les affectations. Les LED USB compatibles et Govee se commandent directement. Les liens WLED et appareils de projet ouvrent leurs commandes.
- **Composants** contient neuf références initiales avec liens fabricant. Vérifier la référence complète, le boîtier et les conditions de mesure. Favoris et ajouts sont locaux.
- **Automatisations** permet d’éditer les seuils des appareils et les règles météo. Pour une déconnexion, choisir État de connexion inférieur à 1. Une règle de prévision utilise le lieu sélectionné au moment de sa création, l’heure locale du lieu, une borne de fin exclue et le seuil choisi. Elle agit au passage en alerte, puis attend la sortie de cet état. La règle est vérifiée toutes les cinq minutes pendant le fonctionnement de NEXUS, avec un cache de prévisions de quinze minutes.

## Météo, BMX et drone

Paris est le point de départ modifiable. La recherche interroge [IGN Géoplateforme](https://geoservices.ign.fr/services-geoplateforme-geocodage) et le [géocodage Open-Meteo](https://open-meteo.com/en/docs/geocoding-api). La géolocalisation demande une autorisation et dépend de Windows et d’Electron. Un clic sur la carte permet de choisir un point sans cette permission.

- Les [prévisions Open-Meteo](https://open-meteo.com/en/docs) et les [réanalyses historiques](https://open-meteo.com/en/docs/historical-weather-api) sont des estimations de modèles. Données sous [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Cet essai vise l’usage personnel selon les [conditions du service gratuit](https://open-meteo.com/en/terms). Les archives de l’année en cours excluent les sept derniers jours. Les réponses périmées des prévisions sont signalées et exclues des alertes.
- Le fond [OpenStreetMap](https://www.openstreetmap.org/copyright) se charge à la demande. Les marqueurs montrent le point choisi et, sur demande, huit points supplémentaires. Renouveler l’échantillonnage après changement de zoom. Le sens des flèches utilise la direction prévue. L’animation de la météo est légère et désactivable.
- La couche [RainViewer](https://www.rainviewer.com/api/weather-maps-api.html) utilise uniquement les images radar passées, avec l’heure de la trame affichée sur le PC. Les lacunes de couverture sont possibles. Les autres couches sont des prévisions horaires. [Windy](https://api.windy.com/map-forecast/pricing) s’ouvre dans le navigateur, sans clé intégrée.
- **BMX Race** et **NEXUS Drone** classent les heures de jour restantes selon les limites du profil. Les valeurs initiales sont des exemples modifiables, y compris pour le DJI Mini 3. Le calcul retient le plus élevé des rapports vent, rafales et probabilité de pluie sur leurs seuils. Orange à partir de 75 %, rouge à partir de 100 %, en cas de précipitations prévues ou de température hors plage. Toute valeur nécessaire manquante exclut le créneau. Le risque de piste humide tient compte de la pluie prévue sur les heures proches. L’état réel de la piste peut différer.
- La hauteur de vent est référencée au sol du modèle. La hauteur de vol réelle, le relief et les obstacles changent le vent local. Les rafales restent à 10 m. Les horaires du soleil et les fenêtres de lumière sont des estimations SunCalc. Un indicateur favorable ne constitue aucune autorisation ni garantie de sécurité. Consulter [Service Public et Géoportail](https://www.service-public.gouv.fr/particuliers/vosdroits/R51382) et le [SIA](https://www.sia.aviation-civile.gouv.fr/).
- Pour une station locale, créer explicitement un projet **Station météo**, y associer les appareils et publier les valeurs `temperature` en °C, `humidity` en % et `pressure` en hPa via le [protocole MQTT](docs/MQTT_PROTOCOL.md) ou le port série du projet. Les écarts comparent la dernière mesure disponible avec le point choisi. Vérifier l’heure du dernier contact et utiliser des pressions de même référence. Aucun autre appareil n’est transformé en station météo.

La recherche transmet le texte saisi aux fournisseurs. Les services météo et de cartographie reçoivent les coordonnées ou les tuiles consultées. Les fonctions locales restent utilisables sans Internet.

## NEXUS Remote

Sur un réseau privé de confiance, choisir l’adresse IPv4 du PC dans **NEXUS Remote** et cliquer sur **Activer**. Le serveur HTTPS écoute uniquement cette interface sur le port 47831. Il ne configure ni routeur ni pare-feu. Ne pas exposer ce port sur Internet. Utiliser le même Wi-Fi sur l’iPhone. Le pare-feu Windows ou l’isolation des clients Wi-Fi peut bloquer la connexion.

Le certificat local auto-signé change à chaque démarrage du serveur. Vérifier son empreinte SHA-256 affichée sur le PC depuis les détails du certificat sur le téléphone. Si cette vérification est impossible, ne pas transmettre de code d’association. **Associer un iPhone** produit un QR privé à usage unique, valide deux minutes. Le jeton de session reste dans le navigateur du téléphone et les autorisations sont conservées en mémoire sur le PC. Actualiser la liste pour révoquer une session. **Arrêter** révoque toutes les sessions. Le téléphone peut lire les mesures et le dernier bulletin, et commander les bandeaux Govee et les LED USB reconnues. Le flashage et les GPIO ne sont pas exposés.

## Développement

Lancer la version avec le dock **Orbite** depuis `Lancer-NEXUS.cmd`. Les cinq boutons au bas de la fenêtre regroupent les 18 destinations. **Système** permet de choisir le thème et d’inverser l’ordre du dock. Voir [le guide de navigation](docs/UTILISATION.md#navigation-orbite).

La copie contient les dépendances. Dans ce dossier, avec Node 26 et npm, utiliser `npm run dev`, `npm test`, `npm run typecheck`, `npm run build`, `npm run test:e2e` ou `npm run test:preview`. Pour recréer les dépendances JavaScript, utiliser `npm ci`. La compilation du module BLE utilise le compilateur .NET Framework de Windows. `npm run preview:package` produit le dossier Windows et l’installateur dans `dist` sans publication. Fermer cette copie avant de la reconstruire. Le test `npm run test:e2e:packaged` et `node scripts/preview-smoke.mjs --packaged` utilisent des profils temporaires. Le second interroge les fournisseurs météo pour Paris et simule le téléphone.

Electron 45.6.1, React 19.3.1, TypeScript 5.9.3 et SQLite intégré sont conservés. Les pages React sont chargées à la demande. Les requêtes typées et validées par Zod passent par le preload. Les services du processus principal gèrent les ports, les accès réseau, les notifications et la base. Les séries COM et les changements de connexion utilisent deux tables supplémentaires créées à l’ouverture. Les préférences visuelles, lieux, plans, profils et composants personnels sont dans le stockage local du profil Electron. Une sauvegarde SQLite seule ne couvre pas ces éléments.

Pour ajouter un type de projet, utiliser l’éditeur intégré dans Projets ou étendre `src/shared/project-types/catalog.ts` avec un identifiant unique, des métriques et commandes déclarées, puis tester le schéma. Les appareils personnalisés peuvent déclarer leur [manifeste](docs/DEVICE_MANIFEST.md). Les sources et le journal de ce lot restent dans la copie d’essai.

- [Série, GPIO et firmware ESP32](docs/ATELIER.md)
- [Journal des changements](CHANGELOG.md)
- [Validation de la version](docs/VALIDATION_PREVIEW.md)
- [Documentation de la version 1.5.5](docs/README_1.5.5.md)

Licence MIT pour le code NEXUS. Les dépendances tierces conservent leurs licences, notamment Mosquitto et esptool, fournis dans vendor.
