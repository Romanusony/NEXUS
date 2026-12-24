# NEXUS

La procédure de préparation et de validation des versions locales est décrite dans [Gestion des versions](docs/GESTION_DES_VERSIONS.md).

NEXUS est une application Windows pour piloter et surveiller vos appareils électroniques (ESP32, MQTT, WLED) depuis un seul endroit, en local sur votre PC.

![NEXUS](assets/branding/logo/nexus-horizontal.svg)

## Ce que fait NEXUS

- **Appareils & projets** : organiser vos appareils par projet, avec des types d'appareils prêts à l'emploi ou personnalisables.
- **MQTT local** : connexion à un broker MQTT (Mosquitto intégré ou broker existant) pour recevoir les mesures et envoyer des commandes.
- **Tableaux de bord** : créer des tableaux de bord avec des widgets (valeurs, graphiques, boutons, états, etc.).
- **WLED** : détecter et contrôler des bandeaux WLED sur le réseau local (on/off, couleur, luminosité, presets).
- **Alertes** : notifications locales Windows, et envoi optionnel via NTFY.
- **Mises à jour** : NEXUS vérifie automatiquement les nouvelles versions au lancement et propose de les installer.
- **Sauvegarde** : export/import des réglages et tableaux de bord, export/import de projets.

Les données restent sur votre ordinateur. Aucun compte ni serveur cloud n'est nécessaire pour l'utilisation normale.

## Installation (Windows)

### Prérequis

- Windows 10 ou Windows 11 (64 bits)
- Rien d'autre à installer pour utiliser NEXUS (l'installateur embarque ce qu'il faut)

### Télécharger et installer

1. Ouvrez la page des versions : https://github.com/Romanusony/NEXUS/releases/latest
2. Téléchargez le fichier `nexus-<version>-setup.exe`.
3. Lancez l'installateur et suivez les étapes.
4. Démarrez **NEXUS** depuis le menu Démarrer.

### Installation en ligne de commande (PowerShell)

Ouvrez PowerShell, puis exécutez la commande suivante :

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

## Govee H613D et Arduino Nano

Consultez le [guide Bluetooth et USB](docs/BLUETOOTH_USB.md) et le [programme Nano](arduino/NexusNano/NexusNano.ino).
Pour une nouvelle carte, consultez le [protocole d’identification et le modèle Arduino/ESP32](docs/DEVICE_MANIFEST.md).

## Premier démarrage

1. Ouvrez **Paramètres** dans NEXUS.
2. Configurez la connexion MQTT (broker local intégré ou broker existant), puis enregistrez.
3. Ajoutez un projet, puis un appareil.
4. Pour un ESP32, utilisez la page **Configuration ESP** pour générer un exemple de configuration (Wi-Fi / MQTT / identifiant appareil) à copier dans votre firmware.

Documentation utile :
- [Utilisation / installation détaillée](docs/UTILISATION.md)
- [Protocole MQTT](docs/MQTT_PROTOCOL.md)
- [Configuration station météo](docs/STATION_METEO.md)

## Données et sauvegarde

- Les données NEXUS sont stockées localement dans `%APPDATA%\NEXUS\`.
- Les journaux sont dans `%APPDATA%\NEXUS\logs\`.
- Pour sauvegarder : **Paramètres > Sauvegarde NEXUS > Exporter**.
- Pour restaurer : **Paramètres > Sauvegarde NEXUS > Importer**.

La désinstallation ne supprime pas automatiquement vos données locales.

## Notes Windows / sécurité

- L'installateur peut être signalé par SmartScreen si la version n'est pas signée. Vérifiez que le fichier provient bien de la page GitHub officielle avant de continuer.
- Smart App Control (Windows) peut bloquer des applications non signées. Le projet recommande d'utiliser un installateur signé pour une distribution publique.
- Le broker MQTT local est prévu pour un usage sur le réseau local. N'exposez pas le port MQTT sur Internet.

## État du projet

NEXUS est un projet personnel en évolution. Les versions et installateurs sont publiés dans l'onglet [Releases](https://github.com/Romanusony/NEXUS/releases).

## Licence

Le code original de NEXUS est distribué sous licence MIT (voir [LICENSE](LICENSE)).
Les composants tiers, notamment ceux de `vendor/mosquitto/`, restent soumis à leurs propres licences indiquées dans leurs fichiers de notice et de licence.
