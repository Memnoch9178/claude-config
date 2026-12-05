# Architecture GPLMS

## Couches

1. **Intégration Claude Code** : `plugin.json`, marketplace, skills, agents,
   commandes, hook `SessionStart`.
2. **Métier** : détection, classification, audit, initialisation, docs,
   validation, configuration.
3. **Infrastructure** : fichiers, chemins XDG/APPDATA, écriture atomique,
   journaux, verrou par fichier unique, processus Git/Claude.
4. **Distribution** : marketplace, package du dépôt, helper de cycle de vie,
   installateurs.

## Flux principal

```text
SessionStart hook (lecture seule)
  → detect (racine, classification, technologies)
  → audit (inventaire, .env par noms, Docker, docs)
  → plan (init/docs en simulation)
  → --apply (manifeste, docs minimaux, index)
  → validate / doctor
  → cycle de vie natif claude plugin
```

## Décisions

- **Pas de dépendance npm** : la CLI utilise Node standard. Cela réduit la
  surface d'approvisionnement et permet un fonctionnement hors ligne.
- **Écriture atomique** : fichier temporaire puis renommage, permissions
  restrictives pour l'état et la configuration.
- **Racine sûre** : refus de `HOME`, de `/`, des répertoires système et des
  parents de `HOME` avant toute initialisation.
- **Préservation** : `init` ne crée que les fichiers absents ; `docs index`
  préserve le contenu hors marqueurs ; `project detach` ne touche pas au code.
- **Hook fail-open** : le contexte de session est un bonus, jamais un blocage.
- **Cycle de vie natif** : `claude plugin marketplace` et `claude plugin` sont
  la seule interface d'installation ; aucun fichier interne de Claude Code n'est
  modifié.

## Données

| Donnée | Emplacement |
|---|---|
| Manifeste projet | `.claude/gplms/manifest.json` |
| Config projet | `.claude/gplms/config.json` |
| Config utilisateur | `$XDG_CONFIG_HOME/gplms/config.json` / `%APPDATA%` |
| État, journaux | `$XDG_STATE_HOME/gplms/` / `%LOCALAPPDATA%` |
| Cache | `$XDG_CACHE_HOME/gplms/` / `%LOCALAPPDATA%` |

Les secrets ne sont jamais stockés par GPLMS. Seuls les noms de variables
`.env` sont inspectés.

## Frontières

- La CLI ne modifie jamais les fichiers internes de Claude Code.
- Le plugin ne supprime jamais un projet, un README ou `./docs`.
- Les skills et agents ne doivent pas élargir les permissions ; les commandes
  d'écriture passent par la CLI avec `--apply`.
- L'analyse Docker reste volontairement minimale ; `docker compose config` est
  la référence externe.
