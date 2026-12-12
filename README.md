# NEXUS

NEXUS est une application Windows pour piloter et surveiller vos appareils ?lectroniques (ESP32, MQTT, WLED) depuis un seul endroit, en local sur votre PC.

![NEXUS](assets/branding/logo/nexus-horizontal.svg)

## Ce que fait NEXUS

- **Appareils & projets** : organiser vos appareils par projet, avec des types d'appareils pr?ts ? l'emploi ou personnalisables.
- **MQTT local** : connexion ? un broker MQTT (Mosquitto int?gr? ou broker existant) pour recevoir les mesures et envoyer des commandes.
- **Tableaux de bord** : cr?er des tableaux de bord avec des widgets (valeurs, graphiques, boutons, ?tats, etc.).
- **WLED** : d?tecter et contr?ler des bandeaux WLED sur le r?seau local (on/off, couleur, luminosit?, presets).
- **Alertes** : notifications locales Windows, et envoi optionnel via NTFY.
- **Sauvegarde** : export/import des r?glages et tableaux de bord, export/import de projets.

Les donn?es restent sur votre ordinateur. Aucun compte ni serveur cloud n'est n?cessaire pour l'utilisation normale.

## Installation (Windows)

### Prérequis

- Windows 10 ou Windows 11 (64 bits)
- Rien d'autre ? installer pour utiliser NEXUS (l'installateur embarque ce qu'il faut)

### Télècharger et installer

1. Ouvrez la page des versions : https://github.com/Romanusony/NEXUS/releases/latest
2. Téléchargez le fichier `nexus-<version>-setup.exe`.
3. Lancez l'installateur et suivez les ?tapes.
4. D?marrez **NEXUS** depuis le menu D?marrer.

### Installation en ligne de commande (PowerShell)

Ouvrez PowerShell, puis ex?cutez :

```powershell
# Remplacez la version par celle que vous voulez installer
$version = "1.5.1"
$url = "https://github.com/Romanusony/NEXUS/releases/download/v$version/nexus-$version-setup.exe"
$out = "$env:USERPROFILE\Downloads\nexus-$version-setup.exe"

Invoke-WebRequest -Uri $url -OutFile $out
Start-Process -FilePath $out
```

L'installateur Windows s'ouvre ensuite normalement.

## Premier d?marrage

1. Ouvrez **Paramètres** dans NEXUS.
2. Configurez la connexion MQTT (broker local int?gr? ou broker existant), puis enregistrez.
3. Ajoutez un projet, puis un appareil.
4. Pour un ESP32, utilisez la page **Configuration ESP** pour g?n?rer un exemple de configuration (Wi-Fi / MQTT / identifiant appareil) ? copier dans votre firmware.

Documentation utile :
- [Utilisation / installation d?taill?e](docs/UTILISATION.md)
- [Protocole MQTT](docs/MQTT_PROTOCOL.md)
- [Configuration station m?t?o](docs/STATION_METEO.md)

## Données et sauvegarde

- Les données NEXUS sont stock?es localement dans `%APPDATA%\NEXUS\`.
- Les journaux sont dans `%APPDATA%\NEXUS\logs\`.
- Pour sauvegarder : **Paramétres > Sauvegarde NEXUS > Exporter**.
- Pour restaurer : **Paramétres > Sauvegarde NEXUS > Importer**.

La d?sinstallation ne supprime pas automatiquement vos donn?es locales.

## Notes Windows / sécurite

- L'installateur peut ?tre signal? par SmartScreen si la version n'est pas sign?e. V?rifiez que le fichier provient bien de la page GitHub officielle avant de continuer.
- Smart App Control (Windows) peut bloquer des applications non sign?es. Le projet recommande d'utiliser un installateur sign? pour une distribution publique.
- Le broker MQTT local est pr?vu pour un usage sur le r?seau local. N'exposez pas le port MQTT sur Internet.

## état du projet

NEXUS est un projet personnel en ?volution. Les versions et installateurs sont publiés dans l'onglet [Releases](https://github.com/Romanusony/NEXUS/releases).

## Licence

Le code original de NEXUS est distribué sous licence MIT (voir [LICENSE](LICENSE)).
Les composants tiers, notamment ceux de `vendor/mosquitto/`, restent soumis à
leurs propres licences indiquées dans leurs fichiers de notice et de licence.
