# Contenu de publication pour le site NEXUS

Ce document est destiné à servir de base au futur site de téléchargement. Les
informations de version et les liens de téléchargement devront être actualisés
à chaque publication.

## Présentation courte

NEXUS est une application Windows locale pour surveiller et contrôler des
appareils électroniques connectés, notamment ESP32. Elle organise les projets,
appareils, mesures, tableaux de bord, widgets et alertes dans une application
unique. Les données restent sur le PC. Le fonctionnement standard n'exige ni
compte ni serveur cloud.

## Téléchargement et compatibilité

- Produit : NEXUS
- Système pris en charge : Windows 10/11 x64 (à confirmer par test de la
  version publiée sur les éditions Windows ciblées).
- Fichier : `nexus-<version>-setup.exe`, installateur NSIS x64.
- Source de téléchargement : le site officiel NEXUS uniquement.
- Mosquitto : version 2.1.4 intégrée au paquet, avec les fichiers de licence
  Eclipse Public License 2.0 et Eclipse Distribution License 1.0 inclus dans
  les ressources installées.
- Signature : ne déclarer la version signée qu'après vérification de la
  signature Authenticode de l'installateur et de tous les exécutables livrés.

Le site doit fournir la version, la date de publication, la taille et la somme
SHA-256 de l'installateur généré. Ne pas publier de somme avant calcul sur
l'artefact final.

## Installation à afficher

1. Télécharger l'installateur x64 depuis le site officiel.
2. Ouvrir le fichier et suivre l'assistant d'installation.
3. Si Windows affiche un avertissement, vérifier que le fichier vient bien du
   domaine officiel et afficher son éditeur/signature avant de continuer.
4. Lancer NEXUS depuis le menu Démarrer ou le raccourci du bureau.
5. Ouvrir **Paramètres → MQTT (broker et appareils)** et cliquer **Enregistrer et connecter**
   après avoir saisi l'adresse et le compte du broker désiré.
6. Pour utiliser le broker local intégré, choisir `mqtt://127.0.0.1:1883`.
   NEXUS démarre Mosquitto livré avec l'application et crée les identifiants.
7. Copier dans le firmware ESP32 les paramètres affichés dans **Paramètres →
   MQTT (broker et appareils)**. Utiliser l'adresse LAN affichée sur l'ordinateur pour
   l'appareil distant, le port affiché et un `clientId` unique correspondant à
   l'identifiant d'appareil.

NEXUS ne modifie pas le pare-feu Windows. Si les appareils du réseau local ne
peuvent pas joindre le broker, autoriser TCP sur le port configuré uniquement
sur le profil de réseau privé. Ne jamais exposer le port MQTT à Internet ni
créer de redirection de port sur le routeur.

## Smart App Control et SmartScreen

Le site doit expliquer honnêtement que les builds non signés peuvent produire
un avertissement SmartScreen, et que Smart App Control peut bloquer l'exécution
de NEXUS ou de Mosquitto. L'installateur n'essaie pas de désactiver ou contourner
ces protections, et Windows ne propose pas d'exception Smart App Control pour
une application individuelle. Avec un build non signé, si Smart App Control
bloque Mosquitto, l'utilisateur peut devoir désactiver manuellement Smart App
Control dans **Sécurité Windows → Contrôle des applications et du navigateur →
Paramètres Smart App Control → Désactivé**. Cette action réduit la protection
contre les applications inconnues et ne doit être envisagée que pour un artefact
obtenu sur le site officiel et vérifié.

La solution de publication recommandée est la signature Authenticode de
l'installateur et de chacun des exécutables embarqués avec un certificat de
confiance. Les clés et certificats privés restent dans le système de livraison
sécurisé, jamais dans le dépôt. Si un binaire vérifié depuis la source officielle
est encore bloqué, l'utilisateur peut consulter **Sécurité Windows → Contrôle
des applications et du navigateur → Paramètres Smart App Control**. Ne pas
présenter la désactivation comme une étape normale : selon la version de
Windows, la réactivation peut nécessiter une réinitialisation ou réinstallation
du système.

## Données, mises à jour et désinstallation

- Les données et réglages NEXUS sont conservés dans `%APPDATA%/NEXUS/`.
- Les journaux sont conservés dans `%APPDATA%/NEXUS/logs/`.
- Faire une sauvegarde dans **Paramètres → Sauvegarde** avant une mise à niveau
  importante ou un changement d'ordinateur.
- Les mises à jour sont manuelles : fermer NEXUS, exécuter le nouvel
  installateur, puis relancer l'application.
- La désinstallation de NEXUS conserve les données utilisateur.
- Mosquitto est embarqué avec NEXUS et n'est pas installé comme service système
  distinct. La désinstallation retire les fichiers de l'application ; la
  configuration et les données utilisateur restent dans `%APPDATA%/NEXUS/`.

## Dépannage à publier

### « Mosquitto introuvable »

Vérifier que l'installation NEXUS provient du site officiel et que le dossier
`resources/mosquitto` contient les fichiers du paquet. Réinstaller la version
officielle si l'installation est incomplète.

### `ECONNREFUSED` sur le port MQTT

Aucun broker n'écoute sur l'adresse et le port indiqués. Pour le broker local,
configurer `mqtt://127.0.0.1:1883`, vérifier que le port n'est pas pris par un
autre service, puis réessayer.

### « Accès refusé » / authentification

Vérifier le compte et le mot de passe du broker. Pour un ESP32 utilisant le
broker NEXUS, recopier les identifiants dans **Paramètres → MQTT (broker et
appareils)**.
Ne jamais publier ni envoyer son mot de passe au support public.

### Appareil non visible dans NEXUS

Vérifier que le PC et l'appareil sont sur le même réseau, que TCP sur le port
MQTT est autorisé par le pare-feu Windows sur réseau privé, et que le `clientId`
est unique et correspond à l'identifiant utilisé dans les topics NEXUS.

## Politique de publication

Avant toute livraison publique : tester l'installation et la désinstallation
sur des VM propres Windows 10 et 11, tester la conservation/restauration des
données, contrôler les notifications et le broker MQTT, analyser l'installateur
et publier sa somme SHA-256. Documenter les limites ou versions de Windows qui
n'ont pas été testées. Ne pas écrire « compatible » pour une édition qui n'a
pas été validée.
