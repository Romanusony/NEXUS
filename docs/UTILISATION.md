# Utiliser NEXUS (Windows)

Ce guide explique comment installer NEXUS et le configurer pour vos appareils.

## Installation

### Navigation Orbite

Dans la version avec le dock Orbite, cliquez sur une section au bas de la fenêtre puis sur la destination. Au clavier, utilisez Tab et Entrée. Échap ferme le panneau et rend le focus à la section. Un clic dans la zone de travail ferme aussi le panneau.

| Section | Destinations |
| --- | --- |
| Tableaux | Tableau de bord, Projets |
| Équipements | Appareils, Capteurs & réseau, Govee, WLED |
| Atelier | Série & GPIO, Composants, Configuration ESP, Flash ESP32, Automatisations |
| Espaces | Plan de maison, NEXUS Weather, NEXUS Drone, BMX Race |
| Système | Paramètres, Diagnostics, NEXUS Remote |

Dans **Système**, choisissez le thème ou inversez l’ordre des cinq commandes. Le profil mémorise ce choix. Le bandeau supérieur indique l’état MQTT. Dans le tableau de bord, **Modifier** ouvre l’éditeur de widgets. **Enregistrer** applique la disposition.

### Installer NEXUS

1. Téléchargez `nexus-<version>-setup.exe` depuis la page Releases du dépôt GitHub.
2. Lancez l'installateur.
3. Démarrez NEXUS depuis le menu Démarrer.

Alternative en ligne de commande (PowerShell) :

```powershell
$version = "1.5.4"
$url = "https://github.com/Romanusony/NEXUS/releases/download/v$version/nexus-$version-setup.exe"
$out = "$env:USERPROFILE\Downloads\nexus-$version-setup.exe"
Invoke-WebRequest -Uri $url -OutFile $out
Start-Process -FilePath $out
```

## Configuration MQTT

1. Ouvrez **Paramètres > MQTT**.
2. Renseignez l'adresse du broker et les identifiants.
3. Pour le broker local intégré, utilisez `mqtt://127.0.0.1:1883` puis enregistrez/connectez.
4. Vérifiez l'état dans **Diagnostics**.

Notes :
- Les identifiants MQTT sont stockés localement sur votre machine.
- Le port MQTT ne doit pas être exposé à Internet.

## Connecter un ESP32

1. Dans NEXUS, créez un projet puis un appareil.
2. Ouvrez **Configuration ESP** pour récupérer/générer les paramètres (Wi-Fi, broker, identifiant, topic).
3. Copiez ces valeurs dans votre firmware.
4. Le firmware doit utiliser le protocole MQTT de NEXUS (voir `MQTT_PROTOCOL.md`).

## Données et sauvegarde

- Données : `%APPDATA%\NEXUS\`
- Logs : `%APPDATA%\NEXUS\logs\`
- Sauvegarde : **Paramètres > Sauvegarde NEXUS > Exporter / Importer**

La désinstallation ne supprime pas automatiquement `%APPDATA%\NEXUS\`.

## Mise à jour

NEXUS vérifie automatiquement les nouvelles versions au lancement (quand une Release GitHub est publiée). Si une mise à jour est disponible, une fenêtre propose de l'installer ou de le faire plus tard.

Mise à jour manuelle :
1. (Recommandé) Exportez une sauvegarde.
2. Fermez NEXUS.
3. Installez la nouvelle version par-dessus.
4. Relancez NEXUS.

## Dépannage

- **MQTT non connecté** : vérifiez l'adresse, le port, le login/mot de passe et l'état du broker dans Diagnostics.
- **Appareil hors ligne** : vérifiez le Wi-Fi, l'alimentation, l'identifiant appareil et les topics MQTT.
- **Avertissement Windows / SmartScreen** : vérifiez la provenance du fichier (Release GitHub officielle). Les builds non signés peuvent déclencher un avertissement.
- **WLED non détecté** : vérifiez que le PC et le bandeau sont sur le même réseau local, puis ajoutez l'IP manuellement si besoin.
