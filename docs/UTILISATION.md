# Installer et maintenir NEXUS

## Installation Windows

1. Récupère `nexus-<version>-setup.exe` depuis la livraison choisie.
2. Lance l’installateur NSIS et sélectionne le dossier si nécessaire.
3. Le paquet contient Mosquitto 2.1.4 avec ses licences. NEXUS démarre son
   broker local automatiquement lors de la configuration MQTT ; aucun service
   Mosquitto séparé n'est nécessaire.
4. Démarre NEXUS depuis le menu Démarrer ou le raccourci du bureau.
5. Configure MQTT dans **Diagnostics** et vérifie que les états indiquent
   « Connecté » et « Géré par NEXUS ».

Les builds actuels ciblent Windows x64. Le build et les essais d’intégration
exécutés pour cette livraison sont vérifiés sur Windows 11 ; un essai sur une
machine virtuelle Windows 10 propre reste requis avant d’annoncer la compatibilité
de cette version sur Windows 10.

## Données, sauvegardes et désinstallation

NEXUS conserve sa base et ses réglages dans `%APPDATA%/NEXUS/`, ses journaux dans
`%APPDATA%/NEXUS/logs/`. Avant une mise à niveau ou un changement de machine,
crée une sauvegarde dans **Paramètres → Sauvegarde** et copie le fichier `.db`
exporté vers un emplacement sûr. Pour restaurer, choisis le fichier dans le même
écran ; NEXUS redémarre ensuite avec les données restaurées.

La désinstallation NSIS conserve les données de l’utilisateur. Pour repartir de
zéro, désinstalle NEXUS puis supprime manuellement `%APPDATA%/NEXUS/` après avoir
conservé les sauvegardes souhaitées.

## Mises à jour

Les mises à jour sont manuelles : ferme NEXUS, lance l’installateur de la
nouvelle version, puis relance l’application. L’installateur met les fichiers
de l’application à jour sans effacer `%APPDATA%/NEXUS/`. Fais une sauvegarde
avant une mise à niveau importante ; les migrations SQLite s’appliquent au
démarrage.

## Smart App Control, signature et notifications

Les installateurs et binaires Mosquitto ne sont pas signés par défaut. Smart App
Control peut bloquer leur exécution. L'installateur NEXUS ne peut pas désactiver
ni contourner cette protection. Sur le build non signé, si Smart App Control
bloque le broker, l'utilisateur peut devoir le désactiver manuellement dans
**Sécurité Windows → Contrôle des applications et du navigateur → Paramètres
Smart App Control → Désactivé**. Cela réduit la protection contre les
applications inconnues ; ne le faire que si l'installateur provient du site
officiel et que sa provenance a été vérifiée. La possibilité de réactivation
dépend de la version de Windows. La solution recommandée pour une publication
publique est de signer l'installateur et les exécutables avec un certificat de
signature de code reconnu, protégé et jamais stocké dans le dépôt.

Si Windows bloque encore un binaire alors que l'utilisateur a vérifié qu'il
provient bien du site officiel NEXUS, il peut consulter **Sécurité Windows →
Contrôle des applications et du navigateur → Paramètres Smart App Control**.
Smart App Control ne propose pas d'exception par application ; sa désactivation
est une décision de sécurité Windows et peut être difficile à annuler selon la
version de Windows. Ne recommande pas sa désactivation comme étape standard.
SmartScreen peut aussi afficher un avertissement distinct pour un éditeur non
reconnu.

Les notifications d’alerte utilisent les notifications Windows standard. Elles
nécessitent que NEXUS soit installé et lancé ; l’envoi NTFY reste une option
distincte, désactivée par défaut.

## Test de charge d’une heure

Sur Windows 11 avec Mosquitto installé, exécute `npm run build` puis :

```powershell
npm run test:soak -- --duration-seconds 3600 --output logs/phase11-mqtt-soak.json
```

Le test démarre un broker temporaire limité à localhost, une instance isolée de
NEXUS et dix appareils simulés à une mesure
par seconde. Il relève les messages reçus/rejetés, le CPU, la mémoire et la
taille SQLite une fois par minute, puis nettoie ses données temporaires. Pour un
contrôle rapide, utilise `--duration-seconds 10`.

## Construire un installateur

Depuis un clone avec les dépendances installées :

```powershell
npm ci
npm test
npm run lint
npm run build:win
```

L’installateur x64 est généré dans `release/phase12/`. Vérifie-le sur une VM propre,
installe-le, lance NEXUS, configure un broker MQTT local, vérifie une notification
et une sauvegarde/restauration, puis désinstalle-le. Confirme que les données
restent présentes après la désinstallation.
