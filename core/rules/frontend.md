---
paths:
  - "**/*.tsx"
  - "**/*.jsx"
  - "**/*.vue"
  - "**/*.svelte"
  - "**/*.astro"
  - "**/*.html"
  - "**/*.css"
  - "**/*.scss"
  - "**/*.sass"
  - "**/*.less"
---
# Frontend — règles conditionnelles

- HTML sémantique d'abord (`header`, `nav`, `main`, `button`, `label`) ; ARIA seulement quand l'élément natif ne suffit pas.
- Accessibilité : contraste ≥ 4,5:1, focus visible, cibles ≥ 44 px, ordre de tabulation logique, `prefers-reduced-motion` respecté.
- État : local d'abord ; dériver plutôt que dupliquer ; remonter l'état seulement quand plusieurs composants en dépendent.
- Frontière serveur/client explicite (Next, Nuxt, SvelteKit) : ne pas importer du code serveur dans le bundle client.
- Styles : tokens ou variables du design system ; pas de valeurs magiques ; mobile-first ; dark mode défini par tokens, pas par inversion.
- Performance : découpage du bundle, chargement différé des routes lourdes, images dimensionnées et compressées, polices limitées, hydration minimale.
- Conventions du framework détecté : règles des hooks React, Composition API Vue, runes Svelte, composants serveur ; ne pas mélanger les paradigmes.
- Tests : requêtes accessibles (`getByRole`, `getByLabelText`), interaction utilisateur, pas d'assertion sur les classes CSS.
- Sérialisation : distinguer les booléens HTML (absent = false) des attributs ARIA énumérés (« false » doit être émis), avec un test par catégorie.
- Un seul mécanisme de visibilité : toute déclaration `display` d'auteur défait l'attribut `[hidden]` ; vérifier le display calculé au navigateur.
- Pré-vol : parcours clavier, contraste, responsive aux breakpoints, bundle et Core Web Vitals, dark mode.
