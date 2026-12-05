# Registre de suivi

Référentiel persistant des travaux et anomalies. Il permet la reprise sans
dépendre de l'historique conversationnel. Les observations qui relèvent de
Task-observer restent dans son journal, pas ici.

- **Base :** commit `06afb59`, branche `mission/industrialisation-2026-12-05`
- **Date de mise à jour :** 2026-12-05
- **Statuts :** `fait`, `partiel`, `ouvert`, `bloqué`

| ID | Domaine | Gravité | État | Constat et preuve | Prochaine action |
|---|---|---|---|---|---|
| AUD-001 | Portabilité | élevée | bloqué | 18 chemins utilisateur en dur dans `core/CLAUDE.md`, `machines/pc-guillaume.json`, `core/hooks/no-script-edit.mjs` ; `doctor` → `paths.hardcoded`. Le rendu portable de `CLAUDE.md` est développé par `memnoch-71` (non commité). | Fusionner le rendu portable, puis relancer `doctor` et exiger 0 occurrence. |
| AUD-002 | Permissions | élevée | ouvert | `core/settings/base.json` et profils `developer`/`autonomous` en `defaultMode: auto` et `additionalDirectories: ["C:/memnoch"]` ; la cible déployée est déjà `acceptEdits` via `memnoch-71`. | Aligner les sources après la fusion des settings ; `doctor` doit rester vert. |
| AUD-003 | Permissions | moyenne | ouvert | `allow` contient `Bash(node *)`, `Bash(pnpm *)`, `Bash(python *)`, `Bash(py *)` ; `doctor` → `permissions.broadAllow`. | Décider la politique : règles étroites ou isolation dédiée ; documenter. |
| AUD-004 | Sécurité MCP | élevée | ouvert | `claude-mem` activé, `trust: unverified`, résolution depuis le répertoire courant ; version installée 17.2.4, registre 15.17.0 ; `doctor` → `mcp.trust`. Risque accepté en 2026-11-19 (D5). | Désactiver ou corriger par un chemin littéral unique et auditer le plugin. |
| AUD-005 | Hooks | moyenne | partiel | 5 hooks enregistrés sur la cible Linux (SessionStart + 4 PreToolUse) ; les sources ne les portent que dans `machines/pc-guillaume.json` (chemins Windows). | Rendre l'enregistrement générique et portable ; tests d'intégration. |
| AUD-006 | Cycle de vie | moyenne | fait | `tools/lifecycle.mjs` (doctor, inventory, status, validate, render, deploy, backup, restore, secret-scan) ; tests 5/5. | Étendre `update`, `reconcile`, `uninstall`. |
| AUD-007 | Installation | moyenne | fait | `install/install.sh` et `install/install.ps1` ; simulation par défaut ; tests 3/3 ; `bash -n` et `--help` vérifiés. | Exécuter `-Apply` sur Linux et Windows, consigner les preuves. |
| AUD-008 | Portabilité | moyenne | fait | `tools/lib/environment.mjs` : plateforme, distribution, XDG/Windows, exécutables ; tests 8/8. | Ajouter macOS et adaptateurs de paquets. |
| AUD-009 | Diagnostic | moyenne | fait | `tools/doctor.mjs` + `tools/lib/checks.mjs` ; 18 contrôles ; cible réelle 0 erreur / 5 avertissements (dont la dérive 0.23.1 → 0.24.0). | Ajouter contrôle de drift par `deploy --check` et inventaire des plugins. |
| AUD-010 | Version Claude Code | faible | ouvert | Observé 2.1.337 ; manifeste `verifiedWith: 2.1.318` ; `doctor` → `claude.version`. | Revalider la configuration avec 2.1.337 puis mettre à jour le manifeste. |
| AUD-011 | Déploiement | moyenne | ouvert | `settings.deploy-manifest.json` contient version/os/profil/fichiers, mais pas commit source, architecture, machine, date de validation ni écarts autorisés. | Étendre `deploy.mjs` (travail `memnoch-71`) ou ajouter un manifeste de mission séparé. |
| AUD-012 | Plugins/Marketplaces | moyenne | ouvert | `enabledPlugins` et `extraKnownMarketplaces` vivent dans `settings.json` ; pas de registre déclaratif avec versions, états, risques. | Créer `core/plugins/registry.json` + schéma + `doctor`. |
| AUD-013 | LSP | faible | ouvert | Les serveurs LSP viennent de plugins (`typescript-lsp`, `pyright-lsp`, `gopls-lsp`) ; aucun registre dédié. | Registre LSP ou section du registre de capacités. |
| AUD-014 | Task-observer | moyenne | ouvert | Version 3.6.0 ; 2 observations ouvertes (`0001`, `0002`) ; starter set de 29 principes non revu. | Revue du starter set selon le protocole ; ne pas éditer le skill hors revue. |
| AUD-015 | Task-observer / observation 0001 | élevée | bloqué | La cause racine est le bloc d'activation figé sur des chemins Windows dans `core/CLAUDE.md` ; le `doctor` la signale. `0001` reste ouverte. | Fermer après fusion du rendu portable et validation Linux/Windows. |
| AUD-016 | CI/CD | moyenne | partiel | Workflow matrice Ubuntu/Windows ajouté ; **non exécuté** — Actions inactives au niveau du compte (`access = none`). | Débloquer côté compte, exécuter la matrice, citer les runs. |
| AUD-017 | Documentation | moyenne | fait | Guides installation Linux/Windows, cycle de vie, diagnostic, DeepSeek ; ADR-0006 ; index mis à jour. | Compléter guides plugins, MCP, LSP, sauvegarde, migration, désinstallation. |
| AUD-018 | Suivi | faible | fait | Ce registre + rapport d'audit + rapport de validation. | Tenir à jour à chaque incrément. |
| AUD-019 | Désinstallation | moyenne | ouvert | Aucun `uninstall` contrôlé ; `mem-backup` couvre la mémoire, pas la configuration. | Concevoir sauvegarde, plan de retrait, restauration et tests. |
| AUD-020 | Audit règles/agents | moyenne | ouvert | Les 16 modules de règles et 16 agents ont été inventoriés, pas relus sémantiquement un par un. | Revue par domaine avec critères de conformité. |
| AUD-021 | Secrets | info | ouvert | `doctor` lit `settings.json` et l'environnement, jamais les coffres ; la détection d'une clé absente/invalide n'est pas prouvée. | Mécanisme natif/coffre documenté, sans lecture de valeur. |
| AUD-022 | Sécurité | moyenne | ouvert | Une restriction `Read` peut être contournée par un autre outil ; les règles larges d'interpréteurs réduisent l'isolation. | Documenter les limites ; isolation conteneur pour les profils à risque. |
| AUD-023 | MCP / version | moyenne | ouvert | Registre `claude-mem` 15.17.0, plugin installé 17.2.4 ; `.mcp.json` préfère `cwd/plugin` et `cwd` aux caches. | Décider la désactivation ou le correctif, puis aligner le registre. |
| AUD-024 | Audits ciblés | faible | fait | `docs/reports/permissions-audit-2026-12-05.md` et `docs/reports/mcp-audit-2026-12-05.md`. | Appliquer les recommandations après décision de l'utilisateur. |

## Ordre de reprise recommandé

1. Fusionner le rendu portable et les settings de `memnoch-71` ; relancer `doctor` et la porte.
2. Traiter AUD-001, AUD-002, AUD-005, AUD-015 ensemble (même cause : chemins et rendu).
3. Décider AUD-003/AUD-004 (permissions larges, MCP non vérifié) avec l'utilisateur.
4. Étendre le manifeste de déploiement (AUD-011) et créer les registres plugins/LSP (AUD-012/013).
5. Revalider avec Claude Code 2.1.337 (AUD-010) puis mettre à jour le manifeste.
6. Revue Task-observer du starter set (AUD-014).
7. Exécuter les installateurs `--apply` sur Linux et Windows (AUD-007), puis la CI (AUD-016).
8. Concevoir la désinstallation (AUD-019) et la revue sémantique des règles/agents (AUD-020).
