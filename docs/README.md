# Documentation

<p align="center">
  <img src="assets/badges/version.svg" alt="Version 0.36.2" height="28">
  <img src="assets/badges/tests.svg" alt="259 tests sur 259" height="28">
  <img src="assets/badges/maturity.svg" alt="43 domaines de maturité" height="28">
</p>

<p align="center">
  <a href="../README.md">README principal</a> ·
  <a href="../ui/README.md">Console web</a> ·
  <a href="adr/ADR-0007-interface-web-autonome.md">ADR-0007</a> ·
  <a href="adr/ADR-0008-autorisations-git-gh-grep-node.md">ADR-0008</a> ·
  <a href="adr/ADR-0009-permissions-minimales.md">ADR-0009</a> ·
  <a href="adr/ADR-0010-protection-main-ci.md">ADR-0010</a> ·
  <a href="adr/ADR-0011-exception-bash.md">ADR-0011</a> ·
  <a href="maturity/README.md">Maturité</a>
</p>

```mermaid
flowchart LR
  ROOT["README principal"] --> UI["ui/README.md"]
  ROOT --> DOCS["docs/README.md"]
  DOCS --> ADR["ADR"]
  DOCS --> GUIDES["Guides"]
  DOCS --> REPORTS["Rapports"]
  DOCS --> MAT["Maturité"]
  DOCS --> TOOLS["tools/README.md"]
  DOCS --> AGENTS["core/agents/README.md"]
  DOCS --> HOOKS["core/hooks/README.md"]
  UI --> ADR7["ADR-0007"]
  DOCS --> ADR8["ADR-0008"]
  UI --> BRIDGE["ui/bridge.mjs"]
  UI --> LAUNCH["ui/launch.mjs"]
  UI --> UNDEPLOY["tools/undeploy.mjs"]
  DOCS --> GPLMS["plugins/gplms/README.md"]
```

## Index des README

| README | Rôle |
|---|---|
| [`../README.md`](../README.md) | Référentiel, fonctionnalités, catalogues, installation, UI, sécurité. |
| [`../ui/README.md`](../ui/README.md) | Console web autonome : installation, vues, déploiement, limites. |
| [`../plugins/gplms/README.md`](../plugins/gplms/README.md) | Plugin GPLMS : installation, commandes, configuration, cycle de vie, limites. |
| [`../plugins/headless-browser/README.md`](../plugins/headless-browser/README.md) | Plugin headless-browser : CLI CDP, captures, parcours, sécurité, limites. |
| [`../core/agents/README.md`](../core/agents/README.md) | Définitions et contrat des 16 agents. |
| [`../core/hooks/README.md`](../core/hooks/README.md) | Hooks et garde-fous. |
| [`../tools/README.md`](../tools/README.md) | Référence des outils et scripts. |
| [`../tests/schemas/README.md`](../tests/schemas/README.md) | Contrats de schémas et fixtures. |
| [`maturity/README.md`](maturity/README.md) | Échelle, synthèse et règles de maturité. |

| Dossier | Contenu |
|---|---|
| `adr/` | Décisions architecturales : référentiel (0001), modèles (0002), permissions (0003), secrets (0004), résolution de plateforme (0005), environnement et cycle de vie (0006), interface web autonome (0007) |
| `guides/` | Guides d'installation, de cycle de vie, de diagnostic et de configuration DeepSeek |
| `reference/` | Index des règles, catalogue des skills et des coûts, protocole de délégation |
| `runbooks/` | Procédures opérationnelles : isolation des exécutions, déploiement |
| `tracking/` | Registre persistant des travaux et anomalies |
| `maturity/` | Référentiel de maturité, backlog et traçabilité |
| `reports/` | Preuves d'audit et de validation datées |

## Documents

| Document | Sujet |
|---|---|
| `adr/ADR-0001-referentiel-claude-config.md` | Le dépôt versionné est la source de vérité |
| `adr/ADR-0002-politique-de-modeles.md` | Modèles DeepSeek, coûts, repli |
| `adr/ADR-0003-politique-de-permissions.md` | Permissions : `auto` + allowlist + gate (accepté) |
| `adr/ADR-0004-secrets.md` | Chemin des secrets : DPAPI existant conservé |
| `adr/ADR-0005-resolution-plateforme.md` | Résolution de plateforme, jetons et rendu portable |
| `adr/ADR-0006-environnement-et-cycle-de-vie.md` | Résolveur d'environnement, diagnostic et CLI de cycle de vie |
| `adr/ADR-0007-interface-web-autonome.md` | SPA mono-fichier, File System Access, pont CLI local et fenêtre `--app` |
| `adr/ADR-0008-autorisations-git-gh-grep-node.md` | Allowlist large `git`/`gh`/`grep`/`node` et retrait du `publish-gate` pour git/gh (remplacé par ADR-0009) |
| `adr/ADR-0009-permissions-minimales.md` | Lectures explicites, mutations distantes en `ask`, exécution inline refusée, gate restauré |
| `adr/ADR-0010-protection-main-ci.md` | Protection de `main`, check Ubuntu requis, actions épinglées et CI bornée |
| `adr/ADR-0011-exception-bash.md` | Exception explicite `Bash(bash *)`, risque assumé et signalé |
| `guides/installation-linux.md` | Installation depuis le dépôt local ou GitHub sous Linux/WSL |
| `guides/installation-windows.md` | Installation sous Windows (PowerShell) |
| `guides/cycle-de-vie.md` | Commandes `lifecycle`, codes de sortie, délégations |
| `guides/diagnostic.md` | `doctor`, interprétation des contrôles et limites |
| `guides/configuration-deepseek.md` | Endpoint, modèles, authentification, non-basculement |
| `tracking/registry.md` | Registre des travaux, anomalies, preuves et prochaines actions |
| `reference/rules-index.json` | Index structurel des 17 modules de règles |
| `reference/skills-catalog.md` | 23 plugins, 19 152 jetons always-on mesurés |
| `reference/agent-delegation.md` | Protocole de délégation et contrats de retour |
| `runbooks/isolation.md` | Niveaux d'isolation, de `--restricted` au conteneur |
| `runbooks/deploy.md` | Déploiement des artefacts et résolution des jetons |
| `runbooks/ci.md` | Protection de `main`, checks requis et vérification de la CI |
| `../ui/README.md` | Console web autonome : installation, vues, déploiement, sécurité et limites |
| `../plugins/gplms/README.md` | Plugin GPLMS : installation, commandes, configuration, cycle de vie et limites |
| `../plugins/headless-browser/README.md` | Plugin headless-browser : navigateur local, captures, parcours, sécurité et limites |
| `reports/validation-2026-11-19.md` | Résultats de validation et limites déclarées |
| `reports/validation-2026-12-05.md` | Validation Linux du 2026-12-05 : porte locale verte |
| `reports/audit-2026-12-05.md` | Audit du référentiel et de l'installation observée |
| `reports/validation-2026-12-05-mission.md` | Validation du premier incrément d'industrialisation |
| `reports/permissions-audit-2026-12-05.md` | Audit des permissions et des limites d'isolation |
| `reports/mcp-audit-2026-12-05.md` | Audit MCP et risque de résolution de `claude-mem` |
| `reports/final-report-2026-12-05.md` | Rapport final de conformité de la mission |
| `reports/integration-2026-12-05.md` | Intégration du rendu portable et de l'industrialisation |
| `maturity/README.md` | Échelle, synthèse et règles de mise à jour de la maturité |
| `maturity/registry.json` | Registre machine-readable des 40 domaines |
| `maturity/backlog.md` | Backlog priorisé et critères d'acceptation |
| `maturity/traceability.md` | Matrice exigence → composant → test → preuve |
| `maturity/progress.md` | État de progression et reprise de la mission |
| `reports/audit-2026-12-05-maturity.md` | Audit initial de la mission de maturité |
| `reports/validation-2026-12-05-maturity.md` | Validation des corrections 0.26.0 |
| `reports/final-report-2026-12-05-maturity.md` | Rapport final et verdict de la mission de maturité |

## Règle de maintenance

La documentation se met à jour dans le même changement que le code. Une commande citée est soit exécutée et sa sortie citée, soit marquée « non vérifiée ».
