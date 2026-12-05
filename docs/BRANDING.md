# NEXUS — Charte d'utilisation de l'identité visuelle

> Les ressources de ce dossier ont été fournies par l'utilisateur. Elles ne
> doivent pas être recréées, remplacées ou déformées. Ce document décrit
> uniquement leur utilisation dans l'application.

---

## 1. Ressources disponibles

```text
assets/branding/
├─ logo/
│  ├─ nexus-principal.svg        Logo vertical : symbole + NEXUS (fond sombre)
│  ├─ nexus-horizontal.svg       Logo horizontal : symbole + NEXUS (fond sombre)
│  ├─ nexus-compact.svg          Version compacte
│  └─ nexus-symbole.svg          Symbole seul, 512 × 512
├─ variations/
│  ├─ nexus-principal-sombre.svg Fond sombre intégré
│  ├─ nexus-principal-clair.svg  Fond clair intégré
│  ├─ nexus-horizontal-sombre.svg
│  ├─ nexus-horizontal-clair.svg
│  ├─ nexus-mono-blanc.svg       Monochrome blanc
│  └─ nexus-mono-noir.svg        Monochrome noir
└─ app-icon/
   ├─ nexus.ico                  Icône application / installateur (multi-résolution)
   ├─ nexus-notification.ico     Icône tray / notification (16–32 px)
   ├─ icone-16 … icone-1024.png  Icônes PNG de l'application
   ├─ notification-16 … 32.png   Icônes PNG de notification
   ├─ nexus-icone.svg            Tuile sombre arrondie + symbole
   ├─ nexus-icone-petite.svg     Variante simplifiée pour 16–24 px
   └─ nexus-zone-notification.svg
```

Le script `scripts/generate_branding.py` documente la génération d'origine. Il
n'est pas exécuté par l'application.

---

## 2. Palette officielle

### 2.1 Couleurs de marque

| Nom             | Hex       | Usage                                       |
| --------------- | --------- | ------------------------------------------- |
| Noir NEXUS      | `#14171C` | Fond principal sombre, tuile de l'icône     |
| Noir profond    | `#0E1116` | Texte sur fond clair, fonds très sombres    |
| Blanc cassé     | `#F4F7FA` | Texte principal sur fond sombre, fond clair |
| Bleu NEXUS      | `#1D7FD6` | Pan gauche du symbole                       |
| Turquoise NEXUS | `#0E9FCB` | Pan droit du symbole                        |
| Cyan clair      | `#7DD3FC` | Début du dégradé, accents doux              |
| Cyan            | `#06B6D4` | Fin du dégradé, accents forts               |
| Cyan vif        | `#22D3EE` | Notifications, focus, données actives       |

Le dégradé officiel du symbole va de `#7DD3FC` à `#06B6D4`. Il ne doit pas être
remplacé par un autre dégradé.

### 2.2 Jetons d'interface — thème sombre

| Jeton             | Valeur    | Rôle                       |
| ----------------- | --------- | -------------------------- |
| `--bg`            | `#14171C` | Fond de l'application      |
| `--surface`       | `#1A1F26` | Cartes, panneaux           |
| `--surface-2`     | `#1F242C` | Surface secondaire, survol |
| `--surface-3`     | `#262D36` | Éléments actifs, champs    |
| `--border`        | `#2A313B` | Bordures discrètes         |
| `--border-strong` | `#3A4350` | Bordures au focus          |
| `--text`          | `#F4F7FA` | Texte principal            |
| `--text-muted`    | `#9AA6B2` | Texte secondaire           |
| `--text-faint`    | `#6B7684` | Texte désactivé            |
| `--accent`        | `#22D3EE` | Accent principal           |
| `--accent-strong` | `#06B6D4` | Accent actif               |
| `--accent-soft`   | `#7DD3FC` | Accent doux                |
| `--brand-blue`    | `#1D7FD6` | Données, séries            |
| `--brand-teal`    | `#0E9FCB` | Données, séries            |

### 2.3 Jetons d'interface — thème clair

| Jeton             | Valeur    | Rôle                          |
| ----------------- | --------- | ----------------------------- |
| `--bg`            | `#F4F7FA` | Fond de l'application         |
| `--surface`       | `#FFFFFF` | Cartes, panneaux              |
| `--surface-2`     | `#EDF2F7` | Surface secondaire            |
| `--surface-3`     | `#E2E8F0` | Éléments actifs, champs       |
| `--border`        | `#D8E0E8` | Bordures                      |
| `--border-strong` | `#B8C4D0` | Bordures au focus             |
| `--text`          | `#0E1116` | Texte principal               |
| `--text-muted`    | `#5B6673` | Texte secondaire              |
| `--text-faint`    | `#8A94A0` | Texte désactivé               |
| `--accent`        | `#0891B2` | Accent lisible sur fond clair |
| `--accent-strong` | `#06B6D4` | Accent actif                  |
| `--accent-soft`   | `#7DD3FC` | Accent doux                   |

### 2.4 Couleurs sémantiques

| État        | Sombre    | Clair     | Usage                       |
| ----------- | --------- | --------- | --------------------------- |
| Connecté    | `#2DD4BF` | `#0F766E` | Appareil en ligne           |
| Silencieux  | `#FBBF24` | `#B45309` | Données peut-être obsolètes |
| Déconnecté  | `#94A3B8` | `#64748B` | Appareil hors ligne         |
| Erreur      | `#F87171` | `#B91C1C` | Erreur, échec               |
| Information | `#22D3EE` | `#0891B2` | Info neutre                 |
| Succès      | `#34D399` | `#047857` | Action réussie              |

Les couleurs sémantiques sont toujours accompagnées d'un libellé et d'une icône.
La couleur seule ne doit jamais porter l'information.

---

## 3. Typographie

- **Interface** : `"Segoe UI Variable", "Segoe UI", system-ui, sans-serif`.
- **Chiffres et mesures** : mêmes polices avec `font-variant-numeric: tabular-nums`.
- **Code, topics, identifiants** : `"Cascadia Mono", "Consolas", monospace`.
- Aucune police à télécharger : le logotype est déjà dessiné en SVG.
- Échelle : 12, 13, 14, 16, 18, 22, 28, 36 px.
- Titres : poids 600, interlignage serré (1.2).
- Texte courant : poids 400, interlignage 1.5.
- Valeurs numériques : poids 600, chiffres tabulaires.
- Éviter les majuscules sur les phrases longues ; les libellés courts en
  majuscules sont réservés aux catégories.

---

## 4. Logo : règles d'utilisation

### 4.1 Choix de la variante

| Contexte                       | Fichier                                             |
| ------------------------------ | --------------------------------------------------- |
| Barre latérale sombre, en-tête | `logo/nexus-horizontal.svg`                         |
| Barre latérale claire          | `variations/nexus-horizontal-clair.svg`             |
| Barre latérale repliée         | `logo/nexus-symbole.svg`                            |
| Écran À propos, accueil        | `logo/nexus-principal.svg` ou variante claire       |
| Fond sombre sans couleur       | `variations/nexus-mono-blanc.svg`                   |
| Fond clair sans couleur        | `variations/nexus-mono-noir.svg`                    |
| Icône de fenêtre               | `app-icon/icone-256.png` ou `nexus.ico`             |
| Installateur / raccourci       | `app-icon/nexus.ico`                                |
| Zone de notification           | `app-icon/nexus-notification.ico`                   |
| Notification Windows           | `app-icon/nexus-zone-notification.svg` ou PNG 16–32 |
| Petite taille ≤ 24 px          | `nexus-icone-petite.svg` / `notification-*.png`     |

### 4.2 Règles

- Conserver les proportions : jamais d'étirement, d'aplatissement ni de rotation.
- Ne pas modifier les couleurs du symbole ni le dégradé.
- Ne pas ajouter d'ombre, de halo, de contour ou d'effet 3D.
- Ne pas recadrer le symbole ou le logotype.
- Ne pas placer le logo sur un fond de faible contraste.
- Respecter une marge de respiration minimale de 25 % de la hauteur du symbole.
- Taille minimale du logotype horizontal : 96 px de large.
- Taille minimale du symbole seul : 24 px (16 px avec la variante simplifiée).
- Le logo n'est jamais utilisé comme élément décoratif répété.
- En cas de doute, utiliser la variante fournie plutôt que d'en fabriquer une.

### 4.3 Zone de respiration

```text
┌─────────────────────────────┐
│            ↕ 25 %           │
│   ┌───────────────────┐     │
│   │      LOGO         │     │
│   └───────────────────┘     │
│            ↕ 25 %           │
└─────────────────────────────┘
```

La marge est calculée sur la hauteur du symbole, pas sur celle du fichier SVG.

---

## 5. Direction visuelle de l'interface

### 5.1 Principes

- Minimalisme technologique, inspiration macOS pour la sobriété.
- Surfaces sombres, bordures fines, peu d'ombres.
- Le cyan est réservé aux actions, aux données actives et au focus.
- Pas de néons permanents, pas de halos, pas d'animations décoratives.
- La lisibilité prime sur l'effet.
- Grille régulière, alignements stricts, espacement généreux.
- Les états vides sont explicites et utiles, jamais décorés inutilement.

### 5.2 Composants

- Rayons : 8 px (petits contrôles), 12 px (champs), 16 px (cartes), 24 px
  (panneaux flottants).
- Bordures : 1 px, couleur `--border`.
- Ombres : très discrètes, uniquement pour les panneaux flottants.
- Boutons primaires : fond cyan, texte sombre, pas de dégradé.
- Boutons secondaires : surface, bordure, texte principal.
- Focus : anneau cyan de 2 px, toujours visible au clavier.
- Champs : fond `--surface-2`, bordure `--border`, focus `--accent`.
- Graphiques : cyan et bleu de la marque, grille discrète, pas de 3D.
- Icônes : trait 1.5–2 px, taille 16/20/24 px, cohérentes entre elles.

### 5.3 Densité

- Espacement de base : 4 px.
- Écarts courants : 8, 12, 16, 24, 32 px.
- Hauteur de ligne de tableau : 44 px.
- Barre latérale : 240 px ouverte, 72 px repliée.
- Barre de titre : 40 px.
- Contenu principal : largeur maximale 1440 px, marges 24–32 px.

### 5.4 Mouvement

- Transitions de 120–180 ms, `ease-out`.
- Aucune animation en boucle.
- Respect de `prefers-reduced-motion`.
- Les graphiques ne s'animent pas en permanence ; une animation d'entrée unique
  est acceptable.
- Les widgets peuvent avoir une transition de valeur, jamais un clignotement.

---

## 6. Mapping CSS proposé

```css
:root {
  --brand-noir: #14171c;
  --brand-noir-profond: #0e1116;
  --brand-blanc: #f4f7fa;
  --brand-bleu: #1d7fd6;
  --brand-turquoise: #0e9fcb;
  --brand-cyan-clair: #7dd3fc;
  --brand-cyan: #06b6d4;
  --brand-cyan-vif: #22d3ee;

  --radius-sm: 8px;
  --radius-md: 12px;
  --radius-lg: 16px;
  --radius-xl: 24px;

  --font-ui: 'Segoe UI Variable', 'Segoe UI', system-ui, sans-serif;
  --font-mono: 'Cascadia Mono', 'Consolas', monospace;
}

[data-theme='dark'] {
  --bg: #14171c;
  --surface: #1a1f26;
  --surface-2: #1f242c;
  --surface-3: #262d36;
  --border: #2a313b;
  --border-strong: #3a4350;
  --text: #f4f7fa;
  --text-muted: #9aa6b2;
  --text-faint: #6b7684;
  --accent: #22d3ee;
  --accent-strong: #06b6d4;
  --accent-soft: #7dd3fc;
}

[data-theme='light'] {
  --bg: #f4f7fa;
  --surface: #ffffff;
  --surface-2: #edf2f7;
  --surface-3: #e2e8f0;
  --border: #d8e0e8;
  --border-strong: #b8c4d0;
  --text: #0e1116;
  --text-muted: #5b6673;
  --text-faint: #8a94a0;
  --accent: #0891b2;
  --accent-strong: #06b6d4;
  --accent-soft: #7dd3fc;
}
```

L'accent pourra être personnalisé par l'utilisateur, mais le logo et le dégradé
du symbole restent inchangés.

---

## 7. À faire / à éviter

### À faire

- Utiliser les fichiers fournis sans les modifier.
- Choisir la variante adaptée au fond.
- Conserver une interface calme, lisible et contrastée.
- Utiliser le cyan avec parcimonie.
- Afficher les états avec couleur + libellé + icône.
- Tester les thèmes sombre et clair sur chaque écran.
- Vérifier le rendu à 100 %, 125 % et 150 % de mise à l'échelle Windows.

### À éviter

- Recréer un logo ou proposer une nouvelle identité.
- Déformer, recolorer ou ombrer les ressources.
- Utiliser le logo comme fond décoratif.
- Multiplier les halos, néons et animations.
- Utiliser le cyan pour du texte long ou des surfaces entières.
- Mélanger plusieurs familles d'icônes.
- Afficher une donnée simulée ou un état inventé.
- Utiliser des images statiques à la place de composants React pour l'interface.

---

## 8. Intégration Electron

- `electron-builder` : `build/icon.ico` ou `assets/branding/app-icon/nexus.ico`.
- Fenêtre principale : `icon: assets/branding/app-icon/icone-256.png`.
- Tray : `nexus-notification.ico` (multi-résolution, net à 16–32 px).
- Notifications : `app.setAppUserModelId('com.nexus.controlcenter')` et icône
  de notification fournie.
- Écran de démarrage : logo principal sur fond `#14171C`, sans animation lourde.
- Les SVG sont importés comme composants ou servis depuis les assets locaux,
  jamais depuis un CDN.
