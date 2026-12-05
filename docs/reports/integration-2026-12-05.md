# Rapport d'intégration — rendu portable et industrialisation

- **Date :** 2026-12-05
- **Base :** `main` `145efe1`
- **Branche d'intégration :** `integration/rendu-portable-2026-12-05`
- **Travail intégré :** `peer/rendu-portable-2026-12-05` (`0c15432`) — session `memnoch-71`
- **Merge :** `1bd1f97`
- **Référentiel :** v0.25.0

## Contexte

La session `memnoch-71` avait développé le rendu portable, le déploiement étendu,
les settings et les hooks dans l'arbre partagé, sans commit. À la demande de
l'utilisateur, son travail a été commité avec attribution sur une branche dédiée,
puis fusionné avec l'industrialisation déjà publiée en 0.24.0.

## Conflit et résolution

Un seul conflit : `tools/README.md`.

- Notre version ajoutait les sections `lifecycle.mjs`, `doctor.mjs` et les
  bibliothèques `environment.mjs`/`checks.mjs`.
- La version du pair ajoutait `platform.mjs`/`template.mjs` et mettait à jour
  les sections `render.mjs` et `deploy.mjs`.

Résolution : une section « Bibliothèques internes » regroupe les deux apports ;
les sections `render` et `deploy` du pair sont conservées intégralement.

## Contenu intégré

- `tools/lib/platform.mjs` et `tools/lib/template.mjs` : contexte de poste et
  substitution de jetons `{{NOM}}`.
- `tools/render.mjs` et `tools/deploy.mjs` : résolution des jetons, déploiement
  de `CLAUDE.md`, des règles et des skills, concaténation des hooks, refus d'un
  OS croisé, manifeste étendu.
- `core/settings` : `defaultMode: acceptEdits`, `CLAUDE_PROJECTS_ROOT`,
  suppression de `C:/memnoch`.
- `core/CLAUDE.md`, `machines/pc-guillaume.json`, hooks : chemins résolus.
- `core/mcp/registry.json` : `claude-mem` désactivé (17.2.4), risque documenté.
- `docs/adr/ADR-0005-resolution-plateforme.md`, `docs/runbooks/deploy.md`,
  `docs/audit/2026-12-05-audit-config.md`.
- Tests du pair : render, deploy, lib, hooks, portabilité.

## Validation consolidée

| Commande | Résultat |
|---|---|
| `node tools/verify.mjs` | **148/148 tests**, 31 contrôles, 198 fichiers, 0 secret, code 0 |
| `node tools/doctor.mjs --json --target ~/.claude` | 0 erreur, 3 avertissements, code 1 |

Avertissements restants :

1. `claude.version` : 2.1.337 observé, manifeste vérifié avec 2.1.318.
2. `permissions.broadAllow` : `Bash(node *)`, `Bash(pnpm *)`, `Bash(python *)`,
   `Bash(py *)`.
3. `deploy.drift` : cible 0.23.1, dépôt 0.25.0.

## Effet sur le registre

- **Corrigés :** AUD-001 (chemins), AUD-002 (`acceptEdits`), AUD-005 (hooks),
  AUD-023 (registre MCP 17.2.4), AUD-025 (intégration).
- **Atténué :** AUD-004 (`claude-mem` désactivé, résolveur non corrigé).
- **Toujours ouverts :** AUD-003, AUD-010, AUD-011, AUD-016, AUD-019, AUD-020,
  AUD-022.

## Ce qui n'est pas prouvé

- Déploiement réel des artefacts 0.25.0 vers `~/.claude` : `deploy --apply`
  n'a pas été exécuté ; la cible reste en 0.23.1.
- Installateur Windows et CI distante : non exécutés.
- Appels DeepSeek facturables : non exécutés.
- Fermeture de l'observation Task-observer 0001 : le code est corrigé, la
  clôture relève du protocole Task-observer.
