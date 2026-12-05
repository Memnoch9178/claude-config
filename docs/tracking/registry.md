# Registre de suivi

Référentiel persistant des travaux et anomalies. Il permet la reprise sans
dépendre de l'historique conversationnel. Les observations qui relèvent de
Task-observer restent dans son journal, pas ici.

- **Base :** `main` `03f0227`, branche `mission/maturite-2026-12-05`
- **Date de mise à jour :** 2026-12-05
- **Statuts :** `fait`, `partiel`, `ouvert`, `bloqué`

| ID | Domaine | Gravité | État | Constat et preuve | Prochaine action |
|---|---|---|---|---|---|
| AUD-001 | Portabilité | élevée | fait | 0 occurrence de chemin utilisateur détectée par `doctor` après le rendu portable ; jetons `{{...}}` et surcharge machine. | Aucune. |
| AUD-002 | Permissions | élevée | fait | `core/settings/base.json` porte `defaultMode: acceptEdits`, `additionalDirectories: []` et `CLAUDE_PROJECTS_ROOT: {{PROJECTS_ROOT}}`. | Aucune. |
| AUD-003 | Permissions | moyenne | ouvert | `allow` contient `Bash(node *)`, `Bash(pnpm *)`, `Bash(python *)`, `Bash(py *)` ; `doctor` → `permissions.broadAllow`. | Décider la politique : règles étroites ou isolation dédiée ; documenter. |
| AUD-004 | Sécurité MCP | élevée | partiel | `claude-mem` est désactivé dans le registre (17.2.4), risque de résolution `cwd` documenté ; `doctor` ne signale plus `mcp.trust`. | Maintenir désactivé ou corriger le résolveur avant réactivation. |
| AUD-005 | Hooks | moyenne | fait | Hooks de base portables (`{{CLAUDE_DIR}}`), rendus par `deploy` ; 5 enregistrés sur la cible Linux ; `doctor` sans avertissement. | Tester l'enregistrement sous Windows. |
| AUD-006 | Cycle de vie | moyenne | fait | `tools/lifecycle.mjs` (doctor, inventory, status, validate, render, deploy, backup, restore, secret-scan) ; tests 5/5. | Étendre `update`, `reconcile`, `uninstall`. |
| AUD-007 | Installation | moyenne | fait | `install/install.sh` et `install/install.ps1` ; simulation par défaut ; tests 3/3 ; `bash -n` et `--help` vérifiés. | Exécuter `-Apply` sur Linux et Windows, consigner les preuves. |
| AUD-008 | Portabilité | moyenne | fait | `tools/lib/environment.mjs` : plateforme, distribution, XDG/Windows, exécutables ; tests 8/8. | Ajouter macOS et adaptateurs de paquets. |
| AUD-009 | Diagnostic | moyenne | fait | `tools/doctor.mjs` + `tools/lib/checks.mjs` ; 18 contrôles ; cible réelle 0 erreur / 3 avertissements (version, règles larges, dérive 0.23.1 → 0.26.0). | Ajouter contrôle de drift par `deploy --check` et inventaire des plugins. |
| AUD-010 | Version Claude Code | faible | ouvert | Observé 2.1.337 ; manifeste `verifiedWith: 2.1.318` ; `doctor` → `claude.version`. | Revalider la configuration avec 2.1.337 puis mettre à jour le manifeste. |
| AUD-011 | Déploiement | moyenne | partiel | Le manifeste porte désormais `renderedAt` et `machine`, mais pas commit source, architecture, date de validation ni écarts autorisés. | Compléter le manifeste et le valider sur un déploiement réel. |
| AUD-012 | Plugins/Marketplaces | moyenne | ouvert | `enabledPlugins` et `extraKnownMarketplaces` vivent dans `settings.json` ; pas de registre déclaratif avec versions, états, risques. | Créer `core/plugins/registry.json` + schéma + `doctor`. |
| AUD-013 | LSP | faible | ouvert | Les serveurs LSP viennent de plugins (`typescript-lsp`, `pyright-lsp`, `gopls-lsp`) ; aucun registre dédié. | Registre LSP ou section du registre de capacités. |
| AUD-014 | Task-observer | moyenne | ouvert | Version 3.6.0 ; 2 observations ouvertes (`0001`, `0002`) ; starter set de 29 principes non revu. | Revue du starter set selon le protocole ; ne pas éditer le skill hors revue. |
| AUD-015 | Task-observer / observation 0001 | élevée | partiel | Cause code corrigée : `core/CLAUDE.md` est rendu portable et `doctor` ne signale plus de chemin en dur. L'observation `0001` reste ouverte. | La clôturer selon le protocole Task-observer après validation Windows et revue. |
| AUD-016 | CI/CD | moyenne | partiel | Workflow matrice Ubuntu/Windows ajouté ; **non exécuté** — Actions inactives au niveau du compte (`access = none`). | Débloquer côté compte, exécuter la matrice, citer les runs. |
| AUD-017 | Documentation | moyenne | fait | Guides installation Linux/Windows, cycle de vie, diagnostic, DeepSeek ; ADR-0006 ; index mis à jour. | Compléter guides plugins, MCP, LSP, sauvegarde, migration, désinstallation. |
| AUD-018 | Suivi | faible | fait | Ce registre + rapport d'audit + rapport de validation. | Tenir à jour à chaque incrément. |
| AUD-019 | Désinstallation | moyenne | ouvert | Aucun `uninstall` contrôlé ; `mem-backup` couvre la mémoire, pas la configuration. | Concevoir sauvegarde, plan de retrait, restauration et tests. |
| AUD-020 | Audit règles/agents | moyenne | ouvert | Les 16 modules de règles et 16 agents ont été inventoriés, pas relus sémantiquement un par un. | Revue par domaine avec critères de conformité. |
| AUD-021 | Secrets | info | ouvert | `doctor` lit `settings.json` et l'environnement, jamais les coffres ; la détection d'une clé absente/invalide n'est pas prouvée. | Mécanisme natif/coffre documenté, sans lecture de valeur. |
| AUD-022 | Sécurité | moyenne | ouvert | Une restriction `Read` peut être contournée par un autre outil ; les règles larges d'interpréteurs réduisent l'isolation. | Documenter les limites ; isolation conteneur pour les profils à risque. |
| AUD-023 | MCP / version | moyenne | fait | Registre aligné sur `claude-mem` 17.2.4 et serveur désactivé ; risque `cwd` documenté. | Ne pas réactiver avant correctif. |
| AUD-024 | Audits ciblés | faible | fait | `docs/reports/permissions-audit-2026-12-05.md` et `docs/reports/mcp-audit-2026-12-05.md`. | Appliquer les recommandations après décision de l'utilisateur. |
| AUD-025 | Intégration | élevée | fait | Branche `peer/rendu-portable-2026-12-05` (`0c15432`) fusionnée dans `1bd1f97` ; porte 148/148, 31 contrôles, 198 fichiers, 0 secret ; `doctor` 0 erreur / 3 avertissements. | Publier la consolidation. |
| AUD-026 | Sécurité / orchestrateur | moyenne | fait | Worker Windows : prompt via stdin, plus de `shell: true`, `.cmd` personnalisé refusé, `--arg` à métacaractères rejeté ; 5 tests ; porte 153/153. | Publier le correctif 0.25.1. |
| AUD-027 | Concurrence / bail | élevée | fait | `Queue.renew` vérifie propriétaire, fencing et expiration ; heartbeat worker ; 3 tests ; F-17. | Tests de crash et de changement d'horloge. |
| AUD-028 | Concurrence / verrou | élevée | fait | Jeton de propriétaire ; `release` ne supprime que son verrou ; 2 tests ; F-18. | Fencing des ressources externes (F-19). |
| AUD-029 | Workers / prompts | élevée | fait | Commande par défaut : prompt sur stdin sur Linux et Windows ; plus de prompt dans `argv` ; F-21. | Commandes personnalisées : documenter le risque résiduel. |
| AUD-030 | Superviseur | élevée | fait | Jeton en en-tête uniquement ; `?token=` refusé ; TLS obligatoire hors boucle locale ; 3 tests dont HTTPS vérifié ; F-22/F-23. | RBAC/OIDC et observabilité. |
| AUD-031 | Maturité | moyenne | fait | `docs/maturity/` : 40 domaines, backlog, traçabilité ; aucun domaine M5/M6. | Exécuter le backlog P0/P1. |
| AUD-032 | Déploiement / provenance | moyenne | fait | Sauvegardes avec suffixe UUID ; manifeste enrichi (`sourceCommit`, `arch`, `nodeVersion`, `provenance`) ; tests de non-collision et de provenance ; F-07/F-09. | Compléter la validation et les écarts autorisés du manifeste. |

## Ordre de reprise recommandé

1. Décider AUD-003/AUD-022 : réduire les règles d'exécution larges ou imposer une isolation.
2. Maintenir `claude-mem` désactivé et corriger son résolveur avant toute réactivation (AUD-004).
3. Exécuter les installateurs `--apply` sur Linux et Windows (AUD-007), puis débloquer et exécuter la CI (AUD-016).
4. Revalider avec Claude Code 2.1.337 (AUD-010) et compléter le manifeste de déploiement (AUD-011).
5. Revue Task-observer du starter set et clôture de l'observation 0001 (AUD-014/015).
6. Créer les registres plugins/marketplaces et LSP (AUD-012/013), concevoir la désinstallation (AUD-019), revue sémantique des règles/agents (AUD-020).
7. Documenter la détection des secrets/credentials (AUD-021).
