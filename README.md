# NEXUS

NEXUS est une application Windows pour piloter et surveiller vos appareils électroniques (ESP32, MQTT, WLED) depuis un seul endroit, en local sur votre PC.

![NEXUS](assets/branding/logo/nexus-horizontal.svg)

## Ce que fait NEXUS

- **Appareils & projets** : organiser vos appareils par projet, avec des types d'appareils préts a l'emploi ou personnalisables.
- **MQTT local** : connexion ? un broker MQTT (Mosquitto intégré? ou broker existant) pour recevoir les mesures et envoyer des commandes.
- **Tableaux de bord** : cr?er des tableaux de bord avec des widgets (valeurs, graphiques, boutons, sats, etc.).
- **WLED** : détecter et contréler des bandeaux WLED sur le réseau local (on/off, couleur, luminosité, presets).
- **Alertes** : notifications locales Windows, et envoi optionnel via NTFY.
- **Sauvegarde** : export/import des réglages et tableaux de bord, export/import de projets.

Les données restent sur votre ordinateur. Aucun compte ni serveur cloud n'est nécessaire pour l'utilisation normale.

## Installation (Windows)

### Prérequis

- Windows 10 ou Windows 11 (64 bits)
- Rien d'autre à installer pour utiliser NEXUS (l'installateur embarque ce qu'il faut)

### Télècharger et installer

1. Ouvrez la page des versions : https://github.com/Romanusony/NEXUS/releases/latest
2. Téléchargez le fichier `nexus-<version>-setup.exe`.
3. Lancez l'installateur et suivez les etapes.
4. Demarrez **NEXUS** depuis le menu Demarrer.

### Installation en ligne de commande (PowerShell)

Ouvrez PowerShell, puis executez :


Ouvrez PowerShell et copiez-collez la commande suivante :

```powershell
$release = Invoke-RestMethod -Uri "https://api.github.com/repos/Romanusony/NEXUS/releases/latest"

$asset = $release.assets | Where-Object { $_.name -like "nexus-*-setup.exe" } | Select-Object -First 1

if (!$asset) {
    throw "Installateur introuvable sur GitHub."
}

$out = "$env:USERPROFILE\Downloads\$($asset.name)"

Write-Host "Installation de NEXUS $($release.tag_name)..." -ForegroundColor Cyan

curl.exe -L --fail --retry 3 -o "$out" "$($asset.browser_download_url)"

if ($LASTEXITCODE -ne 0) {
    throw "Échec du téléchargement."
}

Start-Process -FilePath $out
```

L'installateur Windows s'ouvre automatiquement une fois le téléchargement terminé.


L'installateur Windows s'ouvre ensuite normalement.

## Premier demarrage

1. Ouvrez **Paramètres** dans NEXUS.
2. Configurez la connexion MQTT (broker local intégré ou broker existant), puis enregistrez.
3. Ajoutez un projet, puis un appareil.
4. Pour un ESP32, utilisez la page **Configuration ESP** pour génèrer un exemple de configuration (Wi-Fi / MQTT / identifiant appareil) ? copier dans votre firmware.

Documentation utile :
- [Utilisation / installation détaillée](docs/UTILISATION.md)
- [Protocole MQTT](docs/MQTT_PROTOCOL.md)
- [Configuration station météo](docs/STATION_METEO.md)

## Données et sauvegarde

- Les données NEXUS sont stockées localement dans `%APPDATA%\NEXUS\`.
- Les journaux sont dans `%APPDATA%\NEXUS\logs\`.
- Pour sauvegarder : **Paramétres > Sauvegarde NEXUS > Exporter**.
- Pour restaurer : **Paramétres > Sauvegarde NEXUS > Importer**.

La désinstallation ne supprime pas automatiquement vos données locales.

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
