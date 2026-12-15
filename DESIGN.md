# Le Quiz — Design System & Anti-AI-Slop Constitution

Ce document définit les règles visuelles strictes de **Le Quiz** afin d'éviter l'esthétique générique « AI Slop » (néons gratuits, dégradés violet/indigo, cartes imbriquées, pilules partout) lors de toute modification future.

---

## 1. Interdictions strictes (Anti-AI-Slop)

1. **Zéro effet néon / halo coloré (`box-shadow` coloré interdit)**
   - **Interdit :** `box-shadow` avec des couleurs d'accent (`rgba(245, 158, 11, 0.45)`, `rgba(119, 44, 232, 0.42)`, `rgba(56, 189, 248, ...)`, `shadow-amber-500/30`, etc.).
   - **Obligatoire :** Ombres neutres uniquement (`rgba(0, 0, 0, ...)`) et bordures fines `1px` nettes.

2. **Zéro « gradient soup » (dégradés décoratifs)**
   - **Interdit :** Boutons à dégradé vertical flashy, textes en dégradé (`bg-clip-text text-transparent`), fonds indigo/cyan/violet gratuits, `filter: brightness()` au survol.
   - **Obligatoire :** Couleurs mates et franches avec changement de teinte franc au `:hover` et micro-enfoncement `active:translate-y-px`.

3. **Zéro sur-arrondi & zéro spam de badges « pill »**
   - **Interdit :** Envelopper les métadonnées (catégories, compteurs, statuts, tags) dans des capsules `rounded-full` avec bordure et fond coloré, ou abuser de `rounded-3xl` / `rounded-2xl` partout.
   - **Obligatoire :**
     - Boutons, champs, onglets et contrôles : `rounded-lg` (8px).
     - Conteneurs principaux : `rounded-xl` ou `rounded-2xl` maximum.
     - Métadonnées statiques : texte brut sobre séparé par `·` ou `/` (pas de pilules).

4. **Zéro « cards within cards » et verre dépoli excessif**
   - **Interdit :** Empiler des cartes arrondies à bordure translucide dans d'autres cartes arrondies, utiliser `backdrop-blur` par défaut sur chaque bloc, ou ajouter des bordures épaisses à gauche (`border-l-4`).
   - **Obligatoire :** Surfaces mates et lisibles, séparation par espace négatif et filets `border-white/[0.08]` (`1px`), un seul niveau d'élévation par vue.

5. **Zéro gadget décoratif IA**
   - **Interdit :** Points verts/colorés qui pulsent (`animate-pulse`) à côté des titres statiques, préfixes pseudo-code (`// 01_SECTION`, `>_`), icônes/emojis répétitifs en début de chaque ligne, libellés roleplay artificiels.
   - **Obligatoire :** Icônes réservées aux actions concrètes (`Play`, `Search`, `ArrowLeft`, etc.) et intitulés humains directs.

---

## 2. Palette & Règle 60-30-10

- **60 % Toile neutre (Canvas) :** `#090C15` (fond principal sombre, jamais noir pur `#000000` avec texte gris illisible).
- **30 % Surfaces structurelles :** `#0F1422` / `#080B14` (mode standard) ou `#141022` / `#0F0D18` (mode streamer Twitch), bordures `rgba(255, 255, 255, 0.08)`.
- **10 % Couleur d'accent (CTA primaires & état actif uniquement) :**
  - Mode standard : Ambre mat `#F59E0B` (hover `#FBBF24`, active `#D97706`, texte `#090D16`).
  - Mode Streamer : Violet Twitch mat `#772CE8` (hover `#8945F0`, active `#6520CE`, texte `#FFFFFF`).

---

## 3. Typographie

- **Titres / Display :** `Outfit` (`font-display`) — jamais `Inter` ou `Space Grotesk` par défaut.
- **Corps de texte :** `Plus Jakarta Sans` (`font-sans`).
- **Données, compteurs, chronos, codes :** `JetBrains Mono` (`font-mono tabular-nums`) — **toujours** avec `tabular-nums` pour l'alignement vertical des chiffres.

---

## 4. Pattern de référence pour les boutons d'action principale

Utiliser les classes `.launch-btn-amber` / `.launch-btn-twitch` (définies dans `src/index.css`) avec :
- Fond mat uni, bordure `1px` discrète, ombre noire neutre `0 1px 2px rgba(0, 0, 0, 0.5)`.
- Rayon `rounded-lg`, hauteur minimale `42px`–`44px`, texte sur une seule ligne (`whitespace-nowrap shrink-0`).
- Compteur séparé par un filet vertical (`w-px`) en `font-mono tabular-nums` plutôt qu'entre parenthèses.
- Anneau de focus accessible `focus-visible:outline-2 focus-visible:outline-offset-2`.
