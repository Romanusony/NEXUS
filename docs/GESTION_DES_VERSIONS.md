# Gestion des versions locales

Les versions conservées se trouvent dans `release/NEXUS-V<version>`. Elles contiennent l’installateur et, lorsqu’ils existent, les fichiers de mise à jour associés. Une ancienne version disponible uniquement sous forme décompressée est conservée ainsi.

## Préparer une version

1. Modifier le code et exécuter les tests avec `npm test`.
2. Mettre à jour la version dans `package.json` selon la version souhaitée.
3. Exécuter `npm run build:win`. Le résultat arrive dans `release/mise-a-jour/candidat`.
4. Tester l’installateur et les fonctionnalités sur Windows. Les appareils physiques nécessitent une vérification sur le matériel.
5. Après validation, exécuter `npm run release:validate`. Le candidat est déplacé vers le dossier de version. Utiliser `npm run release:validate -- -Suffix revision2` si cette version existe déjà.

Un candidat existant bloque une nouvelle compilation pour éviter de l’écraser. Valider le candidat ou le supprimer explicitement après avoir décidé de l’abandonner. Le candidat issu de `verification-windows` reste à valider.

`Lancer-NEXUS.cmd` et `npm run build:local` utilisent `release/mise-a-jour/dev` pour les essais. La validation tente de supprimer cette sortie et la copie décompressée du candidat. Fermer NEXUS si Windows signale qu’un fichier est utilisé. Les commandes de validation restent locales et ne publient rien sur GitHub.
