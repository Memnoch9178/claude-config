# Catalogue des skills et plugins

Mesures du 2026-11-19 sur le poste Windows, Claude Code 2.1.318. Le coût « always-on » est la valeur projetée par `claude plugin details <plugin>` : elle est ajoutée au contexte de **chaque** session, avant tout contenu de tâche.

**Mise à jour du 2026-12-05 (poste Linux) :** l'état réel est de 24 plugins activés et 9 désactivés (voir `core/settings/base.json` et `installed_plugins.json`). Les coûts ci-dessous n'ont pas été re-mesurés pour les plugins ajoutés depuis ; `claude-mem` est **désactivé** et non installé (cache 17.2.4), en attente de la correction du résolveur MCP (D5).

## Total mesuré

**23 plugins actifs · ≈ 19 152 jetons always-on** par session, soit environ 1,9 % d'une fenêtre de 1 M. Le coût monétaire marginal est faible en cache touché (0,003 $/M) mais réel en cache manqué (0,15 $/M) : la valeur se joue surtout en attention et en dilution du contexte.

## Répartition

| Plugin | Version | Always-on (tok) |
|---|---|---|
| huggingface-skills | 1.0.35 | 3 220 |
| expo | 1.13.9 | 2 735 |
| claude-mem (cache, non installé, désactivé) | 17.2.4 | 0 (désactivé) |
| qt-development-skills | 1.7.3 | 1 465 |
| qdrant-skills | 1.0.0 | 1 439 |
| ui-design | 1.0.0 | 1 178 |
| mattpocock-skills | 1.3.1 | 1 134 |
| design-research | 1.0.0 | 903 |
| redis-development | 1.4.0 | 871 |
| ux-strategy | 1.0.0 | 709 |
| ui-ux-pro-max | 2.15.0 | 637 |
| design-ops | 1.0.0 | 577 |
| superpowers | 7.0.2 | 568 |
| designer-toolkit | 1.0.0 | 517 |
| chrome-devtools-mcp | 1.11.0 | 484 |
| microsoft-docs | 0.3.1 | 312 |
| langfuse | 1.10.0 | 279 |
| claude-code-setup | 1.0.0 | 114 |
| frontend-design | 1.1.1 | 74 |
| typescript-lsp / pyright-lsp / gopls-lsp | 1.0.0 | 0 |
| playwright (cache, non installé) | commit `0222014` | 0 (MCP en échec) |
| context7 (cache, non installé) | commit `0222014` | désactivé |

## Doublons fonctionnels constatés

| Famille | Sources | Constat |
|---|---|---|
| Conception d'interface | `design-research`, `ux-strategy`, `ui-design`, `design-ops`, `designer-toolkit` (5 plugins) **+** `ui-ux-pro-max` (7 skills) **+** `frontend-design` | Trois familles couvrent le même terrain ; 5 575 jetons always-on avant même `ui-ux-pro-max` et `frontend-design` |
| Serveurs de langage | `typescript-lsp`, `pyright-lsp`, `gopls-lsp` | Aucun coût always-on ; doublon seulement si deux LSP servent le même fichier |
| Documentation | `microsoft-docs` (MCP) vs `context7` | `context7` désactivé ; pas de conflit actif |
| Mémoire | `claude-mem` vs mémoire automatique native (`~/.claude/projects/<projet>/memory/`) | Complémentaires : la mémoire native porte le projet courant, `claude-mem` l'historique inter-sessions |

## Règle d'admission dans un profil

1. Mesurer le coût always-on : `claude plugin details <plugin@marketplace>`.
2. N'admettre un composant que si son usage est **mesuré**, pas supposé.
3. Un composant peu utilisé quitte le profil par défaut et reste disponible dans un profil dédié (`claude plugin disable` / `enable`, ou `CLAUDE_CONFIG_DIR`).
4. Toute admission ou retrait documente le coût avant/après dans le changelog.

## Répartition retenue (Q4, amendée le 2026-11-19)

**Noyau permanent (8)** : `superpowers`, `microsoft-docs`, `claude-code-setup`, `typescript-lsp`, `pyright-lsp`, `gopls-lsp`, `mattpocock-skills`, `qt-development-skills` — environ 4 800 jetons mesurés. `claude-mem` est retiré du noyau tant que D5 n'est pas corrigé.

**Design (6, réactivés)** : `design-research`, `ux-strategy`, `ui-design`, `design-ops`, `designer-toolkit`, `ui-ux-pro-max` — environ 4 500 jetons. Le routage design du `CLAUDE.md` global reste donc opérationnel.

**Désactivés (9)** : `huggingface-skills` + `expo` (5 955 tok), `qdrant`, `redis`, `langfuse`, `chrome-devtools`, `playwright`, `context7`, `claude-mem` (risque D5).

État déployé au 2026-12-05 : **24 activés, 9 désactivés**. Les ajouts ou retraits documentent le coût avant/après dans le changelog.
