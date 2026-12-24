# Atelier NEXUS

## Série

Ouvrir **Série & GPIO**. Fermer Arduino IDE si son moniteur occupe le port, choisir le COM et le débit, puis connecter. Certains Nano et ESP32 redémarrent à l’ouverture. Une liaison USB autonome envoie `HELLO NEXUS 1` après 2,2 secondes pour demander le [manifeste](DEVICE_MANIFEST.md). Elle accepte une carte générique si celle-ci ne répond pas après 6,5 secondes. N’utiliser cette procédure qu’avec des appareils acceptant cette sonde.

Les ports des appareils de projet utilisent la connexion du gestionnaire série existant. **Libérer le port** suspend sa reconnexion jusqu’au clic sur **Reconnecter** ou au redémarrage de NEXUS. Pour transformer un port autonome en appareil de projet, commencer par le déconnecter et l’oublier dans Série & GPIO, puis utiliser Appareils → Ajouter un appareil → Configuration manuelle. Choisir le transport USB et renseigner l’identifiant logique de l’appareil.

Le terminal transmet de 1 à 63 caractères ASCII et ajoute un saut de ligne LF. La réception accepte LF ou CRLF. Pour les courbes, envoyer une ligne par mesure, au choix parmi ces exemples synthétiques de protocole.

```text
23.8
23.8,45.1
temperature:23.8 humidite:45.1
{"schema":1,"type":"telemetry","values":{"temperature":23.8,"humidity":45.1}}
```

Utiliser le point décimal. Jusqu’à 16 voies numériques sont tracées. Les heures sont celles de réception sur le PC. La cadence est une estimation des lignes reçues et peut différer de l’échantillonnage interne du microcontrôleur. En 8N1, chaque octet consomme dix bits. À 115 200 bauds, une ligne de 48 octets, LF compris, donne une limite théorique de 240 lignes/s. La liaison USB, les tampons, le firmware et la charge du PC abaissent ce plafond.

La vue garde 3 000 lignes en mémoire, avec un tampon de réception borné. La pause fige la vue. Les anciennes lignes peuvent être perdues lors d’une longue pause ou d’une surcharge. Le journal TXT contient les lignes filtrées encore en mémoire et le CSV les points de la plage affichée. La base conserve les mesures numériques autonomes par nom de port, au plus une fois par seconde pendant 30 jours. Un autre appareil branché sur le même COM partagera cet historique. Préférer un appareil de projet avec son identifiant pour des mesures pérennes.

## GPIO, protocole série 1

Le firmware annonce un instantané complet en JSON sur une seule ligne au moins toutes les cinq secondes. Exemple de format, avec numéros de broches purement illustratifs.

```json
{"type":"gpio","schema":1,"pins":[{"n":4,"mode":"in","value":0,"analog":627},{"n":5,"mode":"out","value":1,"pwm":180,"writable":true}]}
```

- `n` est le numéro logique de la carte, de 0 à 255. `mode` vaut `in` ou `out` et `value` vaut 0 ou 1. Les champs `analog` et `pwm` sont des valeurs brutes facultatives.
- `writable` vaut faux par défaut. Ne déclarer comme modifiables que les sorties prévues par le câblage et le firmware.
- Le bouton de bascule demande confirmation. NEXUS vérifie à nouveau le numéro unique, la direction, le droit d’écriture et la fraîcheur de l’état, inférieure à dix secondes. Une coupure invalide ces droits.
- La commande envoyée est une ligne telle que `{"schema":1,"type":"gpio_write","n":5,"value":0}`. Le firmware doit refaire les contrôles avec sa propre liste de sorties autorisées, refuser les valeurs invalides et renvoyer l’état réel dans un nouvel instantané. Le panneau ne présume pas la réussite de l’écriture.
- Sans firmware compatible, aucune carte de broches n’est inventée. Le terminal libre est réservé aux commandes que vous connaissez.

## Firmware ESP32

L’import attend une application ESP-IDF .bin seule, au maximum 16 Mio, pour ESP32, S2, C3, S3 ou C6. Les contrôles portent sur l’en-tête, les segments, le descripteur d’application, la somme et le SHA-256 si présent. Ils ne garantissent pas la provenance, le modèle exact du circuit, le câblage ni le comportement du programme.

1. Obtenir le binaire correspondant exactement à votre carte et sauvegarder le firmware et les données. Ne pas utiliser une image fusionnée, un chargeur, une table de partitions ou un binaire signé de format différent.
2. Pour l’USB, vérifier `python --version` dans PowerShell. Cette copie embarque les modules esptool 5.7.0 pour Python 3.13 x64. Le programme utilise `python -P -u -m esptool` avec le dossier vendor/esptool fourni.
3. Déconnecter les autres utilisateurs du port. **Identifier** interroge le circuit avec flash-id et peut réinitialiser la carte. Vérifier la concordance avec la famille indiquée à l’import.
4. **Flasher par USB** redemande une confirmation, puis vérifie la puce via esptool et lit 4 Kio de table à 0x8000. Seule la partition factory non chiffrée à 0x10000 avec une capacité suffisante est acceptée. Ne pas utiliser ce mode sur une carte protégée, à sélection de démarrage OTA ou à partitionnement personnalisé.
5. Le journal affiche la progression remontée par esptool. Ne pas interrompre le processus ni débrancher le câble. Vérifier ensuite le démarrage et le numéro de version sur la carte.

Références [format des images Espressif](https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-reference/system/app_image_format.html) et [commandes esptool](https://docs.espressif.com/projects/esptool/en/latest/esp32/esptool/basic-commands.html).

### Contrat OTA pour un firmware déjà compatible

Utiliser une adresse IPv4 privée et un certificat HTTPS couvrant cette IP, approuvé par le client Node de NEXUS. Les certificats non approuvés sont refusés. Les requêtes utilisent `Authorization: Bearer <jeton>` et refusent les redirections. Le jeton, de 12 à 128 caractères alphanumériques, points, tirets ou soulignés, n’est pas écrit dans la base.

- GET `https://<ip>/nexus/ota` répond par exemple `{"chip":"esp32s3","capacity":2097152}`, avec la capacité réelle en octets.
- Après accord explicite et vérification de la famille et de la capacité, POST sur la même URL transmet le binaire en `application/octet-stream`.
- Le firmware vérifie le jeton, les limites, le modèle et l’intégrité avant activation, puis répond `{"ok":true}` en cas de réussite. Prévoir une partition de secours et un mécanisme de retour arrière sur la carte.

La progression OTA signale les étapes et l’acquittement. Les programmes de démonstration existants ne fournissent pas ce serveur. Aucun flashage n’a été exécuté lors des tests logiciels.
