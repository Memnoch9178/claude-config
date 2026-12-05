---
name: gplms-docs
description: This skill should be used when the user asks to "organize project documentation", "generate a docs tree", "write a README", "maintain README sections", "index documentation", "audit documentation links", or "separate README from roadmap and backlog". It applies the GPLMS documentation taxonomy, README order and validation workflow.
version: 0.1.0
---

# GPLMS — documentation

## Séparation des états

- **AS-IS** : comportement et architecture actuels, avec preuves.
- **TO-BE** : cible, plans et roadmap.
- **GAP** : écarts entre AS-IS et TO-BE.
- **VERIFIED** : éléments vérifiés par un test, une exécution ou une source.
- **HISTORY** : changements et migrations.

Le README principal est **opérationnel** : présentation, téléchargement,
installation, configuration, exécution, puis sections spécifiques. Il ne contient
ni roadmap, ni backlog, ni travaux restants, ni dette technique, ni rapport
d'avancement. Ces contenus vivent dans `./docs`.

## Ordre obligatoire du README

1. Présentation.
2. Téléchargement.
3. Installation.
4. Configuration.
5. Exécution.

Ne pas générer de section vide. Lorsqu'une section ne s'applique pas, l'indiquer
en une ligne. Ajouter ensuite : accès, utilisation, fonctionnalités,
fonctionnement, administration, sécurité, sauvegarde, maintenance, dépannage,
documentation complémentaire, licence.

## Taxonomie adaptative de `./docs`

Créer uniquement les domaines pertinents :

```text
docs/
├── README.md
├── INDEX.md
├── STATUS.md
├── 04-architecture/
├── 06-data/
├── 09-api/
├── 11-infrastructure/
├── 12-security/
├── 13-testing/
├── 16-deployment/
├── 17-operations/
├── 19-claude/
├── 20-planning/
├── 23-decisions/adr/
└── _meta/manifest.json
```

Chaque document porte des métadonnées vérifiables : identifiant, titre, type,
domaine, statut, état AS-IS/TO-BE, sources, relations, méthode de vérification,
preuves, date de revue. Ne jamais inventer une preuve ou une date.

## Index et liens

`docs index` remplit la section entre :

```markdown
<!-- GPLMS:INDEX:START -->
<!-- GPLMS:INDEX:END -->
```

Le contenu hors marqueurs est préservé. `docs audit` vérifie les liens relatifs
et signale les liens cassés, l'absence de `README.md` et d'`INDEX.md`.

## README et `CLAUDE.md`

- Ne pas écraser un README existant : proposer une réconciliation.
- Le README décrit l'état opérationnel actuel ; les plans restent dans
  `./docs/20-planning/`.
- Un `CLAUDE.md` de projet ne doit charger que le contexte utile ; les détails
  vont dans des documents référencés.

## Captures et diagrammes

Toute capture doit provenir d'une instance réelle ou de démonstration, avec un
scénario reproductible, des données fictives, une version et une empreinte.
Ne jamais présenter une maquette comme une capture. Les diagrammes Mermaid
restent dans `./docs`, sauf un schéma d'architecture opérationnel dans le
README.

## Commandes

```bash
node "$CLAUDE_PLUGIN_ROOT/scripts/gplms.mjs" docs init --json
node "$CLAUDE_PLUGIN_ROOT/scripts/gplms.mjs" docs init --apply
node "$CLAUDE_PLUGIN_ROOT/scripts/gplms.mjs" docs index --json
node "$CLAUDE_PLUGIN_ROOT/scripts/gplms.mjs" docs index --apply
node "$CLAUDE_PLUGIN_ROOT/scripts/gplms.mjs" docs audit --json
```

## Limites

L'index couvre les titres Markdown et les liens relatifs ; il ne valide pas les
ancres, les images, les métadonnées ni la fraîcheur des captures. Ces contrôles
restent à planifier dans `./docs`.
