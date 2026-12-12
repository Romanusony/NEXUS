# NEXUS — Protocole MQTT

> **Statut : contrat versionné v1 — phase 4 terminée, phase 5 en cours.**
> Ce document définit le contrat entre NEXUS, le broker Mosquitto local et les
> appareils ESP32. Il est volontairement versionné pour permettre des évolutions
> sans casser les appareils déjà déployés.

---

## 1. Principes

1. **Un seul broker local** : Mosquitto sur l'ordinateur Windows.
2. **Un seul client NEXUS** : une connexion unique, gérée dans le processus
   principal Electron.
3. **Réseau local uniquement** : aucune exposition Internet, aucune redirection
   de port.
4. **Topics versionnés** : préfixe `nexus/v1/`.
5. **Identifiant d'appareil stable** : `deviceId` unique, jamais réutilisé.
6. **Messages JSON validés** : taille limitée, schéma versionné, valeurs
   contrôlées.
7. **Événementiel** : les appareils publient à intervalle configuré ou lors d'un
   changement ; NEXUS n'interroge pas les appareils en boucle.
8. **Présence fiable** : Last Will and Testament (LWT) + horodatage + seuils.
9. **Commandes acquittées** : identifiant unique, accusé de réception, timeout.
10. **Sécurité** : authentification obligatoire, ACL par appareil, broker non
    anonyme.

---

## 2. Identifiant d'appareil

Format recommandé :

```text
^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$
```

Exemples : `station-meteo-01`, `thermo-salon`, `macropad-bureau`.

Règles :

- minuscules, chiffres et tirets uniquement ;
- 3 à 64 caractères ;
- unique dans NEXUS et dans le broker ;
- utilisé comme nom d'utilisateur MQTT de l'appareil ;
- jamais dérivé de l'adresse IP (qui peut changer) ;
- stocké dans la configuration de l'ESP32 et dans NEXUS.

Le `deviceId` est fourni par l'utilisateur ou proposé à partir du nom du projet.
Il peut être modifié avant l'appairage, pas après sans procédure dédiée.

---

## 3. Arborescence des topics

```text
nexus/v1/<deviceId>/telemetry       Mesures
nexus/v1/<deviceId>/state           État de connexion et métadonnées
nexus/v1/<deviceId>/event           Événements ponctuels
nexus/v1/<deviceId>/command         Commandes envoyées par NEXUS
nexus/v1/<deviceId>/command/ack     Acquittement des commandes
nexus/v1/<deviceId>/config          Configuration désirée (retenue)
nexus/v1/<deviceId>/config/state    Configuration appliquée (retenue)
```

### 3.1 Tableau récapitulatif

| Topic          | Émetteur | Abonné   | QoS               | Retenu |
| -------------- | -------- | -------- | ----------------- | ------ |
| `telemetry`    | Appareil | NEXUS    | 0 (1 si critique) | Non    |
| `state`        | Appareil | NEXUS    | 1                 | Oui    |
| `event`        | Appareil | NEXUS    | 1                 | Non    |
| `command`      | NEXUS    | Appareil | 1                 | Non    |
| `command/ack`  | Appareil | NEXUS    | 1                 | Non    |
| `config`       | NEXUS    | Appareil | 1                 | Oui    |
| `config/state` | Appareil | NEXUS    | 1                 | Oui    |

**Pourquoi QoS 0 pour la télémétrie ?** Une mesure de température perdue sera
remplacée par la suivante. Le QoS 1 peut être activé par type de projet pour les
mesures critiques. Les changements d'état, commandes et configurations utilisent
QoS 1.

**Pourquoi des messages retenus pour `state`, `config` et `config/state` ?**
Ils permettent à un nouvel abonné de connaître immédiatement l'état et la
configuration, sans attendre la prochaine publication.

**Attention :** un message retenu peut être obsolète. NEXUS vérifie toujours
`online`, `lastSeen` et la fraîcheur avant d'afficher un état comme actuel.

---

## 4. Abonnements de NEXUS

NEXUS ne crée pas un abonnement par appareil. Il utilise six abonnements de
base par wildcards :

| Abonnement                | QoS | Usage                         |
| ------------------------- | --- | ----------------------------- |
| `nexus/v1/+/telemetry`    | 0   | Mesures de tous les appareils |
| `nexus/v1/+/state`        | 1   | Présence et métadonnées       |
| `nexus/v1/+/event`        | 1   | Boutons, alertes, événements  |
| `nexus/v1/+/command/ack`  | 1   | Acquittements                 |
| `nexus/v1/+/config/state` | 1   | Configuration appliquée       |
| `nexus/v1/+/photos/#`     | 1   | Réponses et transfert photo   |

Un type de projet peut déclarer des topics supplémentaires. Ils sont ajoutés au
routeur avec un compteur de références, puis désabonnés après 30 secondes sans
utilisation. Les six abonnements de base restent actifs tant que MQTT est
connecté.

---

## 5. Payloads

Tous les payloads sont des objets JSON UTF-8. Le champ `schema` indique la
version du format. Les champs inconnus sont ignorés par NEXUS mais journalisés
en mode diagnostic. Les types sont stricts : pas de chaîne numérique implicite.

### 5.1 Télémétrie

Topic : `nexus/v1/<deviceId>/telemetry`

```json
{
  "schema": 1,
  "ts": 1764940800000,
  "seq": 42,
  "values": {
    "temperature": 21.4,
    "humidity": 48.2,
    "pressure": 1013.2,
    "luminosity": 320
  },
  "meta": {
    "rssi": -62,
    "uptime": 12345,
    "fw": "1.2.0"
  }
}
```

Règles :

- `ts` : horodatage UTC en millisecondes, optionnel ;
- si `ts` est absent, aberrant ou décalé de plus de 5 minutes, NEXUS utilise
  l'heure de réception ;
- `seq` : compteur croissant par session de démarrage, optionnel ;
- `values` : objet plat, clés = identifiants de métriques du type de projet ;
- valeurs numériques finies uniquement (`NaN` et `Infinity` refusés) ;
- `meta` : informations techniques optionnelles ;
- taille maximale : 64 Ko ;
- profondeur JSON maximale : 8 niveaux ;
- nombre maximal de clés : 200.

### 5.2 État

Topic : `nexus/v1/<deviceId>/state`

Message de connexion (retenu) :

```json
{
  "schema": 1,
  "online": true,
  "ip": "192.168.1.42",
  "mac": "AA:BB:CC:DD:EE:FF",
  "model": "ESP32-WROOM-32",
  "fw": "1.2.0",
  "capabilities": {
    "metrics": [
      { "key": "temperature", "label": "Température", "unit": "°C", "precision": 1 }
    ],
    "commands": [
      { "key": "set_interval", "label": "Intervalle", "kind": "number", "unit": "s" },
      { "key": "restart", "label": "Redémarrer", "kind": "action" }
    ],
    "widgets": ["temperature"]
  },
  "rssi": -62,
  "uptime": 12345,
  "ts": 1764940800000
}
```

`capabilities` est facultatif. Lorsqu'il est publié, il décrit les capacités de
l'appareil lui-même, sans dépendre du projet auquel il est associé :

- `metrics` décrit les clés envoyées dans `telemetry.values` (`key`, `label`,
  `unit`, `precision`) ;
- `commands` décrit les commandes auxquelles l'appareil sait répondre (`key`,
  `label`, `kind` : `action`, `boolean` ou `number`, et `unit` facultative) ;
- `widgets` décrit les widgets adaptés à son interface.

NEXUS affiche ces capacités annoncées par l'appareil en priorité. Les projets
continuent de fournir des valeurs par défaut pour les anciens appareils qui ne
publient pas encore ce champ. Pour ajouter un nouveau matériel, son firmware
publie ses propres capacités dans `state`, ses valeurs dans `telemetry` et
s'abonne à `command` pour exécuter les commandes annoncées. Le même contrat
fonctionne pour les capteurs, écrans, boutons et actionneurs.

Last Will (retenu, publié par le broker en cas de déconnexion brutale) :

```json
{
  "schema": 1,
  "online": false,
  "reason": "lwt",
  "ts": 1764940800000
}
```

À la déconnexion volontaire, l'appareil publie lui-même un état `online: false`
avec `reason: "shutdown"`, puis se déconnecte proprement.

### 5.3 Événement

Topic : `nexus/v1/<deviceId>/event`

```json
{
  "schema": 1,
  "ts": 1764940800000,
  "type": "button",
  "key": "macro-1",
  "action": "pressed",
  "data": {}
}
```

Types prévus : `button`, `alert`, `boot`, `config_applied`, `error`, `custom`.
Les événements sont journalisés et peuvent déclencher des automatisations.

### 5.4 Commande

Topic : `nexus/v1/<deviceId>/command`

```json
{
  "schema": 1,
  "id": "5f0c2b1e-8a4d-4c3e-9f7a-2d1b6c8e4a10",
  "cmd": "set_interval",
  "args": { "seconds": 30 },
  "ts": 1764940800000
}
```

- `id` : UUID v4 généré par NEXUS, unique ;
- `cmd` : commande déclarée par le type de projet ;
- `args` : objet validé par le schéma de la commande ;
- NEXUS attend un ACK sous 5 secondes, réessaie au maximum 2 fois, puis marque
  la commande comme échouée ;
- une commande peut être « fire-and-forget » si le type le déclare, mais l'ACK
  est recommandé.

Pour le type `weather-station`, `set_interval` attend `args.seconds` en secondes
(le formulaire NEXUS peut aussi envoyer `args.value`). La valeur doit être un
entier de 1 à 3600. `restart` demande un redémarrage du firmware. Ces commandes
ne sont appliquées que si le firmware les prend en charge ; les réglages
persistants utilisent de préférence le topic `config`.

### 5.5 Acquittement

Topic : `nexus/v1/<deviceId>/command/ack`

```json
{
  "schema": 1,
  "id": "5f0c2b1e-8a4d-4c3e-9f7a-2d1b6c8e4a10",
  "ok": true,
  "result": { "interval": 30 },
  "error": null,
  "ts": 1764940800000
}
```

En cas d'échec :

```json
{
  "schema": 1,
  "id": "5f0c2b1e-8a4d-4c3e-9f7a-2d1b6c8e4a10",
  "ok": false,
  "result": null,
  "error": "valeur hors plage",
  "ts": 1764940800000
}
```

NEXUS ignore un ACK dont l'`id` est inconnu ou déjà traité.

### 5.6 Configuration

Topic désiré (retenu) : `nexus/v1/<deviceId>/config`

```json
{
  "schema": 1,
  "revision": 3,
  "settings": {
    "intervalSeconds": 30,
    "temperatureOffset": -0.4
  },
  "ts": 1764940800000
}
```

Topic appliqué (retenu) : `nexus/v1/<deviceId>/config/state`

```json
{
  "schema": 1,
  "revision": 3,
  "settings": {
    "intervalSeconds": 30,
    "temperatureOffset": -0.4
  },
  "applied": true,
  "ts": 1764940800000
}
```

NEXUS stocke la configuration désirée et sa révision par appareil. L'interface
permet de modifier un objet plat contenant au plus 50 valeurs (chaînes, nombres
finis ou booléens), puis publie le message en QoS 1 retenu. La connexion
MQTT republie aussi les configurations désirées après reconnexion. L'appareil
applique, puis republie l'état avec `applied: true` et la même révision. NEXUS
affiche la configuration comme synchronisée uniquement si cette révision
correspond à la révision désirée.

Pour un projet `weather-station`, la fiche propose les clés `report_interval_seconds`
(1 à 3600), `temperature_offset_c` (-50 à 50) et `humidity_offset_pct` (-100 à
100). Les topics restent ceux du protocole versionné et ne sont pas modifiables
par appareil.

### 5.7 Gestion des photos sur MQTT

La gestion des photos du cadre utilise le broker MQTT local. NEXUS ne contacte
pas de serveur HTTP sur l'ESP32. Les appareils sans stockage d'images n'ont pas
à implémenter ces topics.

NEXUS envoie les opérations sur `nexus/v1/<deviceId>/photos/request` avec un
identifiant UUID `id`, `schema: 1` et une action :

```json
{"schema":1,"id":"<uuid>","action":"list","offset":0,"limit":8}
```

Le cadre répond sur `photos/response`. La liste est paginée (8 photos par page)
et contient le nom et la taille de chaque fichier. `delete` prend un champ
`name`; `preview` prend le même champ et répond d'abord avec la taille, le format
et le nombre de blocs, puis avec les blocs binaires sur
`photos/preview/<uuid>/<index>`, puis un message `phase: "done"`. Les blocs font
au plus 768 octets et les aperçus sont limités à 8 Mo.

Pour l'envoi, NEXUS commence par envoyer `action: "upload_start"` avec la taille
et le nombre de blocs. Après l'acquittement, les blocs JPEG bruts de 768 octets
maximum sont envoyés en QoS 1 sur `photos/upload/<uuid>/<index>`. NEXUS termine
par `action: "upload_finish"`; le cadre vérifie la taille et la signature JPEG,
enregistre sur la carte SD et confirme le nom du fichier. La taille maximale
d'envoi est de 1,5 Mo. Les réponses des opérations reviennent sur
`photos/response` avec le même UUID et `ok: true` ou `ok: false`.

---

## 6. Présence et péremption

NEXUS combine trois mécanismes :

1. **LWT** : le broker publie `online: false` si l'appareil disparaît.
2. **Message `state`** : l'appareil publie `online: true` à la connexion.
3. **Horodatage `lastSeenAt`** : mis à jour à chaque message valide.

Un seul tick global de 5 secondes parcourt les appareils. Aucun timer par
appareil.

### 6.1 États

| État      | Condition                                                        |
| --------- | ---------------------------------------------------------------- |
| `unknown` | Aucune communication depuis l'ajout                              |
| `online`  | Message valide récent, `online: true`                            |
| `stale`   | Silence supérieur à `staleAfter`                                 |
| `offline` | LWT reçu, `online: false`, ou silence supérieur à `offlineAfter` |
| `error`   | Erreur de validation ou de commande répétée                      |

Seuils par défaut, adaptés à l'intervalle attendu du type de projet :

```text
staleAfter  = max(2 × intervalleAttendu, 30 s)
offlineAfter = max(5 × intervalleAttendu, 120 s)
```

Ils sont configurables par type de projet. Un appareil qui republie redevient
`online` immédiatement. Les transitions sont journalisées ; les messages
identiques ne créent pas d'événement en double.

### 6.2 Affichage

L'interface affiche toujours un libellé en plus de la couleur :

- **Connecté** — données à jour ;
- **Silencieux** — dernières données peut-être obsolètes ;
- **Déconnecté** — aucune donnée récente ;
- **Connexion en cours** ;
- **Erreur** ;
- **Jamais contacté**.

---

## 7. Validation et robustesse

### 7.1 Contrôles

- Taille du payload ≤ 64 Ko (configurable).
- JSON strict, pas de commentaires, pas de champs dupliqués.
- Schéma Zod par topic et par type de projet.
- Nombres finis, plages min/max, unités cohérentes.
- Horodatage plausible, sinon heure de réception.
- Limite de débit par appareil : 20 messages/s par défaut.
- Limite de commandes : 5 par seconde et par appareil.
- File d'attente bornée : la télémétrie non critique peut être abandonnée en cas
  de saturation, jamais les commandes ni les états.

### 7.2 Erreurs

- Un message invalide est ignoré, compté et journalisé avec un échantillonnage
  pour éviter de saturer les logs.
- Un appareil qui envoie trop d'erreurs passe en état `error` et peut être
  temporairement ignoré.
- Une erreur MQTT ne bloque jamais l'interface : l'état de connexion est affiché
  et la reconnexion continue en arrière-plan.

### 7.3 Reconnexion

- Backoff exponentiel avec jitter : 1 s, 2 s, 4 s… jusqu'à 60 s.
- Réabonnement explicite des six topics de base après connexion.
- Les commandes en attente sont annulées et marquées échouées si la connexion
  tombe ; l'utilisateur peut les relancer.
- L'état de connexion est publié dans l'interface (connecté, reconnexion,
  déconnecté, erreur).

---

## 8. Découverte mDNS

Service annoncé par l'ESP32 :

```text
_nexus._tcp
```

TXT recommandés :

```text
id=station-meteo-01
type=weather-station
model=ESP32-WROOM-32
fw=1.2.0
proto=1
```

NEXUS écoute ces annonces et propose les appareils dans « Appareils ». La
découverte ne remplace pas l'authentification MQTT : un appareil découvert doit
être associé à un projet et recevoir des identifiants. L'ajout manuel (ID,
adresse IP) reste disponible si mDNS est bloqué par le réseau ou le pare-feu.

L’application écoute `_nexus._tcp` dans le processus principal et lit les TXT
`id`, `type`, `model` et `fw`. Un candidat mDNS reste une simple aide visuelle :
dès qu’un appareil autorisé publie sur le broker, NEXUS le crée automatiquement
dans « Appareils », même sans projet associé. L’utilisateur peut ensuite le
renommer et le rattacher à un projet. Si mDNS est filtré par Windows ou le point
d’accès, l’ajout manuel reste disponible.

---

## 9. Sécurité du broker

### 9.1 Configuration Mosquitto type

```conf
listener 1883 0.0.0.0
allow_anonymous false
password_file C:/ProgramData/NEXUS/mosquitto/passwd
acl_file C:/ProgramData/NEXUS/mosquitto/acl

persistence true
persistence_location C:/ProgramData/NEXUS/mosquitto/
autosave_interval 300

log_dest file C:/ProgramData/NEXUS/mosquitto/mosquitto.log
log_type error
log_type warning
log_type notice
connection_messages true
```

Le port 1883 doit être accessible depuis le réseau local pour les ESP32, mais
**jamais depuis Internet**. Le pare-feu Windows doit autoriser l'entrée sur le
profil « privé » et, si possible, uniquement le sous-réseau local. NEXUS ne
modifie pas silencieusement le pare-feu : il guide l'utilisateur.

Si l'ordinateur possède plusieurs interfaces, une adresse d'écoute précise peut
être configurée dans les paramètres NEXUS. Le port est modifiable en cas de
conflit.

### 9.2 Comptes

- `nexus` : compte de l'application, accès à tous les topics `nexus/v1/#`.
- `nexus-device` (ou `nexus-device-esp` si le compte applicatif porte déjà ce
  nom) : compte partagé par tous les ESP32. Le mot de passe est généré par NEXUS
  et affiché dans Diagnostics. Chaque appareil reste isolé par son clientId.

**Contrainte fondamentale : le clientId MQTT doit être identique au `deviceId`
utilisé dans le topic.** Par exemple, un ESP32 doit se connecter avec le clientId
`cadre-photo-01` pour publier sur `nexus/v1/cadre-photo-01/...`. Les ACL basées
sur `%c` refusent tout autre topic.

Exemple d'ACL :

```conf
# Application NEXUS
user nexus
topic readwrite nexus/v1/#

# Compte partagé des appareils : le pattern %c développe le clientId
pattern readwrite nexus/v1/%c/#
```

Les mots de passe sont générés avec un CSPRNG, stockés chiffrés côté NEXUS via
`safeStorage` (DPAPI Windows), et écrits dans le fichier `passwd` de Mosquitto
avec `mosquitto_passwd`. Les journaux ne contiennent jamais de mot de passe.

Un appareil autorisé qui publie pour la première fois est enregistré
automatiquement, sans projet. Ce compromis est adapté à un réseau personnel :
toute personne connaissant le compte partagé pourrait usurper un clientId, mais
ne peut pas sortir du namespace `nexus/v1/` ni dépasser les ACL par clientId.

### 9.3 TLS optionnel

Pour un niveau de sécurité supérieur, un listener TLS peut être ajouté :

```conf
listener 8883 0.0.0.0
cafile C:/ProgramData/NEXUS/mosquitto/certs/ca.crt
certfile C:/ProgramData/NEXUS/mosquitto/certs/server.crt
keyfile C:/ProgramData/NEXUS/mosquitto/certs/server.key
tls_version tlsv1.2
```

Contraintes : provisionner la CA et éventuellement un certificat par ESP32,
surcoût mémoire sur le microcontrôleur, gestion de l'expiration. Le TLS sera
proposé en option après validation de la chaîne de base. Le trafic reste sur le
réseau local, mais l'authentification et les ACL sont obligatoires dès le départ.

### 9.4 Bonnes pratiques

- Ne jamais exposer 1883 ou 8883 sur la box Internet.
- Désactiver l'anonyme.
- Renouveler les mots de passe des appareils en cas de doute.
- Supprimer les comptes des appareils retirés.
- Vérifier les ACL après chaque ajout.
- Journaliser les connexions refusées.
- Sauvegarder la configuration du broker avec les données NEXUS.

---

## 10. Cycle de vie du broker dans NEXUS

1. Au démarrage, NEXUS cherche Mosquitto :
   - chemin configuré par l'utilisateur ;
   - `PATH` ;
   - `C:\Program Files\mosquitto\mosquitto.exe`.
2. Il teste si un broker écoute déjà sur le port configuré.
3. Si un broker répond, NEXUS s'y connecte sans en lancer un autre.
4. Sinon, il génère la configuration et lance Mosquitto en processus enfant.
5. Il surveille le processus et le port ; en cas d'arrêt inattendu, il redémarre
   avec backoff (maximum 5 tentatives, puis alerte).
6. À la fermeture de NEXUS, il arrête proprement le processus enfant.
7. En mode « broker externe », NEXUS ne gère ni le démarrage ni l'arrêt.

Le broker en processus enfant ne nécessite pas de droits administrateur. Un
service Windows reste possible pour les utilisateurs avancés.

---

## 11. Attentes vis-à-vis du firmware ESP32

Un appareil compatible NEXUS doit :

1. se connecter au Wi-Fi local ;
2. se connecter au broker avec `deviceId` comme nom d'utilisateur et le mot de
   passe fourni ;
3. publier un LWT `online: false` retenu sur `state` ;
4. publier `online: true` retenu à la connexion ;
5. publier la télémétrie à l'intervalle configuré ou lors d'un changement ;
6. s'abonner à `command` et répondre sur `command/ack` ;
7. s'abonner à `config`, appliquer et republier `config/state` ;
8. utiliser NTP pour `ts`, ou omettre `ts` ;
9. se reconnecter avec backoff en cas de perte Wi-Fi/MQTT ;
10. ne jamais publier sur les topics d'un autre appareil.

Un firmware de référence sera fourni pour la station météo.

---

## 12. Simulateur et tests

Avant de disposer d'un ESP32, un simulateur Node ou Python permettra de tester :

- connexion/déconnexion ;
- LWT et présence ;
- télémétrie périodique ;
- commandes et ACK ;
- configuration et révision ;
- messages invalides et limites de débit ;
- coupure et reprise du broker.

Le simulateur utilisera exactement les mêmes topics et payloads que le firmware,
afin de valider le contrat avant le matériel réel.

Le simulateur disponible est `scripts/mqtt-simulator.mjs`. Il accepte le nom
d'utilisateur par option ou variable d'environnement et demande le mot de passe
sans l'afficher dans un terminal interactif (ou le lit depuis
`NEXUS_MQTT_PASSWORD` en mode non interactif), jamais depuis les arguments de commande. Il publie un état
retenu avec LWT et une télémétrie périodique. Il applique les corrections et
l'intervalle de la configuration météo, ainsi que les commandes `set_interval`
et `restart`, puis renvoie un ACK de succès ou d'erreur. Le redémarrage est
simulé dans le processus (réinitialisation du compteur et de l'uptime), sans
redémarrer le processus Node.

Le broker géré par NEXUS utilise un compte applicatif chiffré, un compte partagé
pour les ESP32 et des ACL qui limitent chaque appareil à `nexus/v1/%c/#`
(`%c` = clientId). Le clientId doit donc être identique au `deviceId` du topic.
Le simulateur se connecte avec `--id` comme clientId. NEXUS n’ajoute aucune règle
au pare-feu Windows. L’utilisateur doit vérifier l’autorisation du profil réseau
privé avant de connecter un ESP32.

La validation matérielle ESP32/WLED a été confirmée le 10 décembre 2026 et
consignée dans `docs/ROADMAP.md`. Les garde-fous du routage sont également
couverts par les tests unitaires, et le protocole par l'intégration Mosquitto
avec des clients simulés. Pour un broker externe, la gestion des comptes reste
à la charge de l'administrateur du broker.

---

## 13. Évolutions prévues

- `schema: 2` pour de nouveaux champs, avec compatibilité ascendante.
- Topics spécifiques par type de projet (macropad, écran, module de commande).
- OTA firmware via HTTP local ou MQTT (hors périmètre initial).
- TLS et certificats par appareil.
- Provisionnement Wi-Fi et identifiants par portail captif ou QR code.
- Compression des payloads pour les appareils très contraints (non prioritaire).
