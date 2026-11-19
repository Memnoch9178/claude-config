---
paths:
  - "**/*.html"
  - "**/*.astro"
  - "**/*.md"
  - "**/*.mdx"
  - "**/sitemap*"
  - "**/robots.txt"
  - "**/public/**"
  - "**/pages/**"
---
# SEO — règles conditionnelles

- Contenu rendu côté serveur ou pré-rendu ; liens HTML crawlables ; pas de contenu essentiel derrière du JavaScript non exécuté.
- Une seule balise `title` unique et descriptive par page ; meta description utile ; URL canonique absolue.
- Un seul `h1` par page, hiérarchie de titres cohérente, contenu structuré.
- `sitemap.xml` et `robots.txt` cohérents avec les routes réelles ; pas de blocage accidentel ; redirections 301, pas de chaînes.
- Données structurées JSON-LD adaptées au type de contenu, valides, cohérentes avec le visible.
- Internationalisation : `hreflang` réciproque, URLs localisées, pas de duplication non canonique.
- Performance et Core Web Vitals : LCP, INP, CLS ; images dimensionnées, polices maîtrisées, cache.
- Accessibilité et mobile-first : un contenu identique pour tous les agents utilisateurs ; pas de cloaking.
- Pré-vol : metadata, canonical, sitemap, robots, JSON-LD, Lighthouse sur une page représentative.
