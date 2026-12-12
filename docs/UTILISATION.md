# Utiliser NEXUS (Windows)

Ce guide explique comment installer NEXUS et le configurer pour vos appareils.

## Installation

1. T?l?chargez `nexus-<version>-setup.exe` depuis la page Releases du d?p?t GitHub.
2. Lancez l'installateur.
3. D?marrez NEXUS depuis le menu D?marrer.

Alternative en ligne de commande (PowerShell) :

```powershell
$version = "1.5.1"
$url = "https://github.com/Romanusony/NEXUS/releases/download/v$version/nexus-$version-setup.exe"
$out = "$env:USERPROFILE\Downloads\nexus-$version-setup.exe"
Invoke-WebRequest -Uri $url -OutFile $out
Start-Process -FilePath $out
```

## Configuration MQTT

1. Ouvrez **Param?tres > MQTT**.
2. Renseignez l'adresse du broker et les identifiants.
3. Pour le broker local int?gr?, utilisez `mqtt://127.0.0.1:1883` puis enregistrez/connectez.
4. V?rifiez l'?tat dans **Diagnostics**.

Notes :
- Les identifiants MQTT sont stock?s localement sur votre machine.
- Le port MQTT ne doit pas ?tre expos? ? Internet.

## Connecter un ESP32

1. Dans NEXUS, cr?ez un projet puis un appareil.
2. Ouvrez **Configuration ESP** pour r?cup?rer/g?n?rer les param?tres (Wi-Fi, broker, identifiant, topic).
3. Copiez ces valeurs dans votre firmware.
4. Le firmware doit utiliser le protocole MQTT de NEXUS (voir `MQTT_PROTOCOL.md`).

## Donn?es et sauvegarde

- Donn?es : `%APPDATA%\NEXUS\`
- Logs : `%APPDATA%\NEXUS\logs\`
- Sauvegarde : **Param?tres > Sauvegarde NEXUS > Exporter / Importer**

La d?sinstallation ne supprime pas automatiquement `%APPDATA%\NEXUS\`.

## Mise ? jour

1. (Recommand?) Exportez une sauvegarde.
2. Fermez NEXUS.
3. Installez la nouvelle version par-dessus.
4. Relancez NEXUS.

## D?pannage

- **MQTT non connect?** : v?rifiez l'adresse, le port, le login/mot de passe et l'?tat du broker dans Diagnostics.
- **Appareil hors ligne** : v?rifiez le Wi-Fi, l'alimentation, l'identifiant appareil et les topics MQTT.
- **Avertissement Windows / SmartScreen** : v?rifiez la provenance du fichier (Release GitHub officielle). Les builds non sign?s peuvent d?clencher un avertissement.
- **WLED non d?tect?** : v?rifiez que le PC et le bandeau sont sur le m?me r?seau local, puis ajoutez l'IP manuellement si besoin.
