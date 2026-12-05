# Rapport d'audit et de consolidation — configuration Claude Code

**Date :** 2026-12-05
**Poste :** Linux Debian 13, utilisateur `memnoch`, Claude Code 2.1.337
**Dépôt :** `/home/memnoch/.config/claude-config` (source de vérité)
**Périmètre :** dépôt, `~/.claude` déployé, plugins, skills, agents, hooks, MCP, modèles, mémoire, orchestration, fournisseur IA.

## 0. Verdict

Les corrections de portabilité et de reproductibilité sont **écrites, validées et déployées sur Linux** (114 tests, 31 contrôles de schéma, scan de secrets sur 172 fichiers ; `deploy --check` conforme). Le déploiement live a été exécuté le 2026-12-05 après le signal de la session concurrente (`06afb59` poussé sur `origin/main`).

> **L'installation est déclarée opérationnelle sur Linux pour le périmètre audité.** Elle n'est pas déclarée pleinement opérationnelle multi-plateforme : l'exécution Windows n'a pas été testée sur un poste Windows (le rendu et les tests statiques le sont), et deux risques résiduels restent documentés et désactivés (`security-guidance` avec modèles Anthropic par défaut ; `claude-mem` D5 non réactivé).

| Critère | État |
|---|---|
| Dépôt portable, sans chemin de compte | **satisfait** (garde `tests/portability/`) |
| Rendu Windows et Linux reproductible | **satisfait** (tests) ; exécution Windows non testée |
| `settings.json` déployé = rendu du dépôt | **satisfait** (`deploy --check` conforme) |
| Hooks du référentiel enregistrés | **satisfait** (SessionStart + 4 PreToolUse, pipe-tests de refus) |
| `acceptEdits` par défaut | **satisfait** (dépôt et déployé) |
| Fournisseur DeepSeek exclusif pour l'inférence | **vérifié** ; trafic de contrôle Anthropic résiduel documenté |
| `claude-mem` inactif et risque D5 identifié | **satisfait** (désactivé, non installé) |
| Task-observer : revue initiale et backlog | **revue faite** ; 0001 actionnée après déploiement, 0002 ouverte |

## 1. Méthode

1. Audit non destructif du dépôt et de `~/.claude` (inventaires, hash, mtimes, `git status`).
2. Trois audits parallèles en lecture seule : portabilité, fournisseur/précédence, composants/claude-mem.
3. Vérification live du fournisseur : appel réel `GET https://api.deepseek.com/models` via `tools/models.mjs` (jeton lu dans l'environnement, jamais affiché).
4. Corrections dans le dépôt, tests de non-régression, rendu et déploiement vers une cible temporaire.
5. Revue task-observer du backlog et import des principes pertinents.
6. Coordination avec la session concurrente : partition de fichiers, aucun commit/push de cette session, déploiement live différé.

Aucun secret n'a été affiché : seuls présence/absence, noms de variables, tailles et hash ont été rapportés. Le répertoire `~/.config/claude-deepseek/**` n'a pas été lu.

## 2. État initial (avant corrections)

| Élément | Constat |
|---|---|
| Dépôt | HEAD `a7a79fb`, `VERSION` 0.23.0, arbre propre au démarrage |
| `settings.json` déployé | mtime 16:09:26 ; SHA réel `19d85042…f13f3` ≠ manifeste `5f6655e3…395ae` ; `defaultMode: acceptEdits` posé manuellement ; **aucune clé `hooks`** |
| `CLAUDE.md` déployé | version Windows littérale (`C:/Users/<compte>`, Git Bash, `C:/memnoch`), inapplicable sur Linux |
| Manifeste | `machine: "linux-local"` alors que `machines/linux-local.json` n'existe pas → non reproductible |
| Hooks | 5 fichiers copiés à 15:42 mais non enregistrés ; `checkpoint-state` absent ; le log `checkpoints.log` était alimenté à la main |
| Plugins | 24 installés/activés, 9 désactivés dans le déployé ; `claude-mem` désactivé |
| `claude-mem` | absent de `installed_plugins.json` ; cache 17.2.4 ; registre MCP le déclarait `enabled: true` en 15.17.0 ; dépendance Bun absente |
| Fournisseur | `ANTHROPIC_BASE_URL=https://api.deepseek.com/anthropic`, modèles `deepseek-flash[1m]` / `deepseek-flash` ; jeton présent dans l'environnement ; `ANTHROPIC_API_KEY` absent |
| OAuth | `oauthAccount` présent dans `~/.claude.json` ; `.credentials.json` = 2 octets (vide) ; base URL figée sur DeepSeek → pas de repli opérationnel |
| Catalogue modèles | `fetchedAt` 2026-11-19, TTL expiré depuis ~15 jours |
| Baseline tests | 78 tests Node OK ; étape schémas **en échec** (`ModuleNotFoundError: yaml`) ; scan de secrets OK |

## 3. Anomalies et causes racines

| # | Grav. | Anomalie | Cause racine | État |
|---|---|---|---|---|
| A1 | P0 | Instructions d'activation task-observer inapplicables sous Linux ; lookup même-lot impossible | `core/CLAUDE.md` Windows littéral, aucun rendu de `CLAUDE.md` au déploiement | **corrigé dans le dépôt**, déploiement à faire |
| A2 | P0 | Dérive dépôt ↔ déployé ; manifeste non certifiant | éditions manuelles après déploiement ; `--check` limité à `settings.json` ; machine absente | **corrigé dans l'outillage** |
| A3 | P0 | Garde-fous inertes sous Linux | hooks présents seulement dans la couche machine Windows ; base sans `hooks` | **corrigé dans le rendu**, déploiement à faire |
| A4 | P0 | `defaultMode` non reproductible | base/profils `auto`, déployé `acceptEdits` | **corrigé** (base et profils `acceptEdits`) |
| A5 | P0 | `claude-mem` déclaré activé/15.17.0, en réalité cache 17.2.4 non installé ; D5 intact | registre/documentation non réconciliés ; résolveur MCP par `cwd` | **désactivé et registre corrigé** ; risque non corrigé |
| A6 | P1 | Hooks non portables | `no-script-edit` : racines `C:/memnoch`, journal `C:/Users/...` ; `checkpoint-gate` : `.claude` figé, casse repliée sous Linux | **corrigé** ; `no-script-edit` échoue désormais fermé sans racine connue |
| A7 | P1 | Rendu croisé contaminé ; BOM ; cible de déploiement non vérifiée | résolveur lisant l'hôte ; `JSON.parse` sans `utf-8-sig` ; aucun contrôle `target == CLAUDE_DIR` | **corrigé** |
| A8 | P1 | Règles Windows chargées sur `.py`/`.sh` Linux ; commandes `python` | `paths` trop larges ; docs non alignées sur `python3` | **corrigé** (règles, docs, allowlist) |
| A9 | P1 | `security-guidance` : modèles Anthropic par défaut, installation pip non épinglée au SessionStart | code du plugin tiers | **non corrigé** ; décision de routage requise |
| A10 | P2 | Registre MCP obsolète (versions, notes machine) | non réconcilié avec le cache réel | **corrigé** pour claude-mem/playwright/context7 |
| A11 | P2 | `~/.claude/skills/synced/` : 13 skills hors dépôt, inertes | cache de synchronisation CLI non géré | signalé |
| A12 | P2 | `graphify` : SKILL.md en PowerShell uniquement | bundle tiers | signalé ; non édité (tiers) |
| A13 | P2 | Schémas non exécutables sans PyYAML | dépendance supposée présente | **corrigé par la session concurrente** (commit `efbb5fb`) ; validé ici |
| A14 | P3 | Bits exécutables absents (`100644`) | dépôt importé sans `chmod +x` | sans effet : invocation `bash`/`node` documentée |

## 4. Corrections effectuées

### Résolution centralisée des chemins
- `tools/lib/platform.mjs` (nouveau) : OS cible, architecture, home, `CLAUDE_CONFIG_DIR`, racine dépôt, racine projets, temporaire, `node`/Python/bash, séparateurs, capacités. Précédence machine > env > défaut dérivé du home ; aucun nom de compte.
- `tools/lib/template.mjs` (nouveau) : substitution `{{NOM}}` stricte, récursive sur les structures JSON, échec sur jeton inconnu.

### Rendu
- `tools/render.mjs` : résolution des jetons après fusion ; garde de rendu croisé (contexte complet obligatoire) ; BOM toléré ; concaténation des hooks entre couches avec remplacement possible via `$overrides`.
- `tools/deploy.mjs` : refuse un `--os` différent du poste et une cible ≠ `CLAUDE_DIR` ; déploie `settings.json`, hooks, agents, `CLAUDE.md` rendu (fragment OS), règles et skills ; `--check` couvre tous les artefacts demandés ; manifeste enrichi (claudeMd, rules, skills, backup par artefact).

### Configuration
- `core/settings/base.json` : `defaultMode: acceptEdits` ; hooks `SessionStart` + 4 `PreToolUse` avec `{{NODE_EXE}}`/`{{CLAUDE_DIR}}` ; `additionalDirectories: []` ; `CLAUDE_PROJECTS_ROOT` ; `claude-mem` false ; 10 plugins officiels ajoutés pour reproduire l'état déployé ; marketplaces `claude-plugins-official` et `claude-code-plugins` déclarées ; `Bash(python3 *)` **non ajouté** : ce serait un élargissement de permission, refusé par la règle utilisateur et le classifieur ; décision utilisateur à prendre (voir §13). Les commandes `python3` restent soumises à confirmation.
- Profils : `developer` et `autonomous` héritent d'`acceptEdits` ; `minimal` déclare `manual` via `$overrides`.
- `os/linux/settings.fragment.json` : deny lecture/écriture du coffre `{{HOME}}/.config/claude-deepseek/**`.
- `os/windows/settings.fragment.json` : deny GitHub CLI ; `os/*/claude-fragment.md` : adaptateurs OS explicites.
- `machines/pc-guillaume.json` : plus aucun nom d'utilisateur ; jetons `{{NODE_EXE}}`, `{{HOME}}`, `$platform.projectsRoot` ; `additionalDirectories: ["{{PROJECTS_ROOT}}"]` (le Windows conserve `C:/memnoch`, le Linux reste `[]`) ; hooks cc-safety-net conservés et concaténés à la base.
- `core/CLAUDE.md` : tous les chemins remplacés par des jetons ; `{{OS_FRAGMENT}}` ; plus de `%TEMP%` ni `~/.claude` dans le cœur.
- `core/rules/windows.md` : retrait des motifs `**/*.py` et `**/*.sh`.

### Hooks et outils
- `core/hooks/checkpoint-gate.mjs` : `CLAUDE_CONFIG_DIR` honoré ; casse repliée uniquement sous Windows.
- `core/hooks/no-script-edit.mjs` : racines = `CLAUDE_PROJECTS_ROOT` + racine `.git` du cwd et du répertoire effectif ; **fail-closed** si aucune racine connue ; journal sous `CLAUDE_CONFIG_DIR` ; casse Windows seulement.
- `tools/mem-backup.mjs`, `tools/supervisor/server.mjs` : répertoire de sauvegardes sous `CLAUDE_CONFIG_DIR`.
- `tools/orchestrator/worker.mjs` : `shell` activé sous Windows pour résoudre `claude.cmd`.

### Données et documentation
- `core/models/catalog.json` : rafraîchi par un appel réel au 2026-12-05 (mêmes deux modèles).
- `core/mcp/registry.json` : claude-mem 17.2.4 désactivé/non installé, D5 non corrigé ; playwright/context7 alignés sur le cache ; notes machine retirées.
- `docs/reference/skills-catalog.md` : état réel 24 actifs / 9 désactivés, claude-mem retiré du noyau.
- `docs/adr/ADR-0005-resolution-plateforme.md`, `docs/runbooks/deploy.md`, `tools/README.md` : décision, procédure, maintenance.
- `core/agents/*`, `core/memory/README.md` : commandes `python3` (ou `python` sous Windows).

### Tests ajoutés
- `tests/lib/platform.test.mjs` (8 tests : résolution Linux/Windows, forme bash, template strict).
- `tests/render/render.test.mjs` : jetons, `$platform`, composition des hooks, rendu croisé refusé, jeton non résolu.
- `tests/deploy/deploy.test.mjs` : artefacts complets, `--check`, dérive, refus d'OS étranger, manifeste.
- `tests/hooks/checkpoint-gate.test.mjs` : refus/allow après décision, exclusion du répertoire de config, entrée illisible.
- `tests/hooks/no-script-edit.test.mjs` : cas Windows et Linux, racine `.git`, fail-closed.
- `tests/portability/portability.test.mjs` : aucun chemin de compte, jetons déclarés, couche machine sans nom de compte.

## 5. Fichiers modifiés

Modifiés : `core/CLAUDE.md`, `core/agents/README.md`, `core/agents/agent-smith.md`, `core/hooks/README.md`, `core/hooks/checkpoint-gate.mjs`, `core/hooks/no-script-edit.mjs`, `core/mcp/registry.json`, `core/memory/README.md`, `core/models/catalog.json`, `core/rules/windows.md`, `core/settings/base.json`, les trois profils, `docs/reference/skills-catalog.md`, `machines/pc-guillaume.json`, `os/linux/settings.fragment.json`, `os/windows/settings.fragment.json`, `tests/deploy/deploy.test.mjs`, `tests/render/render.test.mjs`, `tests/schemas/validate.py`, `tools/README.md`, `tools/deploy.mjs`, `tools/mem-backup.mjs`, `tools/orchestrator/worker.mjs`, `tools/render.mjs`, `tools/supervisor/server.mjs`.

Ajoutés : `docs/adr/ADR-0005-resolution-plateforme.md`, `docs/runbooks/deploy.md`, `docs/audit/2026-12-05-audit-config.md`, `os/{linux,windows}/claude-fragment.md`, `tools/lib/{platform,template}.mjs`, `tests/{lib,portability,hooks}/…`, `tests/hooks/no-script-edit.test.mjs`.

Supprimé : `core/hooks/no-script-edit.test.mjs` (déplacé sous `tests/hooks/`, seuls les fichiers de `tests/` étant exécutés par la porte).

Les fichiers de la session concurrente (`tools/verify.mjs`, `tests/tools/verify.test.mjs`, `.gitignore`, `README.md`, `docs/README.md`, `docs/reports/**`, `.github/**`, `VERSION`, `manifest.json`, `CHANGELOG.md`) n'ont pas été touchés. En conséquence, `VERSION` reste 0.23.1 et `CHANGELOG.md` ne documente pas encore les changements de ce rapport : une entrée de version mineure (0.24.0) reste à ajouter par le propriétaire de ces fichiers, en même temps que le commit de ces changements.

## 6. Composants installés et activés

| Composant | État vérifié |
|---|---|
| Plugins | 24 installés/activés, 9 désactivés ; `installed_plugins.json` cohérent avec le déployé ; 24 `installPath` existent |
| Skills du référentiel | `task-observer` 3.6.0 et `graphify` : identiques au dépôt, visibles en session |
| `~/.claude/skills/synced/` | 13 skills Anthropic en cache, sans `SKILL.md` racine, inertes et non gérés |
| Agents | 16 déployés, 16 SHA-256 conformes au manifeste et au dépôt |
| Hooks du référentiel | fichiers conformes au manifeste initial ; **non enregistrés** dans le déployé ; correctif prêt |
| Hooks de plugins | `security-guidance` actif (logs), `hookify` sans règles, `superpowers` SessionStart |
| MCP | 2 serveurs HTTP actifs (`microsoft-learn`, `qt-docs`) ; 4 déclarés non installés ; claude-mem `stdio` non installé |
| claude-mem | cache 17.2.4, non installé, aucune base, aucun processus, Bun absent |
| Orchestration | outils et tests dans le dépôt ; non déployée, aucun processus, aucun port en écoute |
| Mémoire | schéma présent ; aucune donnée ; claude-mem inactif |

## 7. Fournisseur IA effectivement vérifié

| Preuve | Résultat |
|---|---|
| Endpoint | `https://api.deepseek.com/anthropic` (settings, base, env) |
| Appel réel | `GET https://api.deepseek.com/models` → **200**, deux modèles : `deepseek-flash`, `deepseek-v4-pro` |
| Authentification | `ANTHROPIC_AUTH_TOKEN` présent ; `ANTHROPIC_API_KEY` absent ; pas de Bedrock/Vertex |
| Injection | `~/.config/claude-deepseek/env.sh` (mode 600), sourcé par `~/.bashrc:139-141`, `~/.profile:36-38`, `~/.zshrc:6-8` ; reproductible pour tout shell qui source ces rc |
| Modèle de session | `deepseek-flash[1m]` ; le suffixe `[1m]` est une notation client ; l'API liste `deepseek-flash` |
| Connexions live | 7 connexions TLS de la session vers `api.deepseek.com` (3.173.21.63) ; 1 vers `api.anthropic.com` (contrôle/OAuth, pas d'inférence) |
| Repli Anthropic | structurellement présent (`oauthAccount`) mais non opérationnel : credentials 2 octets, pas de clé API, base URL DeepSeek figée |
| Catalogue | rafraîchi le 2026-12-05, identique aux deux modèles |

**Réserve :** un lancement sans shell interactif (systemd, GUI, IDE avec env différent) n'aurait pas le jeton, absent de `settings.json` ; il échouerait contre DeepSeek plutôt que de basculer vers Anthropic. La connexion de contrôle Anthropic doit être surveillée si l'exclusivité est une exigence stricte.

## 8. Résultats des tests

Commande finale :

```
CLAUDE_CONFIG_PYTHON=<venv>/bin/python node tools/verify.mjs
```

| Étape | Résultat |
|---|---|
| Schémas | **31 contrôles, 0 échec** (tous les fragments, agents, registre, catalogue, fixtures négatives) |
| Tests Node | **114 tests, 114 pass, 0 fail, 0 skipped** |
| Scan de secrets | **aucun secret dans 172 fichiers** |
| Déploiement complet vers cible temporaire | **62 artefacts**, `--check` conforme, aucun jeton non résolu |
| Déploiement live `~/.claude` | **62 artefacts**, sauvegarde `settings.json.bak-20261205T154159Z`, `--check` → `conforme` |
| Hooks live (pipe-tests) | checkpoint-gate : deny ; no-script-edit : deny ; publish-gate : ask ; secret-scan : deny |
| Portabilité | 3 tests verts : aucun chemin de compte, jetons déclarés, machine sans nom de compte |

Baseline initiale : 78 tests OK, schémas en échec faute de PyYAML. L'environnement de validation a été fourni par un venv temporaire (`/tmp/cc-verify-venv`), dépendances épinglées `jsonschema==4.25.1`, `PyYAML==6.0.3`.

**Non exécuté :** aucun test sur un poste Windows réel ; la compatibilité Windows est couverte par les rendus et tests unitaires, pas par une exécution.

## 9. Task-observer

- Revue initiale exécutée le 2026-12-05 ; record `~/.claude/task-observer/skill-observations/reviews/2026-12-05/REVIEW.md`.
- **Observation 0001** (activation sur chemins étrangers) : cause racine corrigée dans le dépôt (templates + renderer + deploy), déployée le 2026-12-05, `--check` conforme ; **statut actioned**, `resolved: 2026-12-05`.
- **Observation 0002** (déploiement de config live face à une session concurrente) : créée, open, cible `core/CLAUDE.md`, laissée à la prochaine revue.
- 10 principes du starter set importés avec `Origin:` (4, 7, 11, 12, 16, 20, 24, 25, 28, 29) ; analyse des 29 consignée dans le record (6 déjà couverts, 13 non applicables, aucun doublon/contradiction).
- `last-review-date.txt` = 2026-12-05 ; `review-started.txt` = `completed 2026-12-05` ; 0 bundle staged/presented.

## 10. Compatibilité Windows / Linux

**Validé :**
- Rendu des settings pour les deux OS, avec contexte explicite ; refus de rendre l'autre OS sans contexte.
- Fragments OS de `CLAUDE.md` ; aucun jeton non résolu.
- Hooks composés base + machine ; commandes rendues avec le node et le `CLAUDE_DIR` de la cible.
- Garde de portabilité interdisant les chemins de compte.
- Refus de déployer un OS différent du poste et une cible ≠ `CLAUDE_DIR`.

**Non validé / résiduel :**
- Exécution réelle sur Windows (hooks, Git Bash, statusline, cc-safety-net, `py` au lieu de `python`).
- `graphify` reste PowerShell-only (bundle tiers).
- `new-observation.sh` (skill tiers) n'accepte que les racines POSIX `/*` ; l'activation rendue utilise `/c/...` sous Windows, donc le chemin couvert, mais l'appel direct `C:/...` échoue.
- PowerShell est absent sous Linux : l'agent `sysadmin` et les règles `PowerShell(...)` y sont sans effet.
- CI toujours `ubuntu-latest` uniquement, sans matrice Windows ni version Node épinglée.

## 11. Risques résiduels

| Risque | Gravité | Recommandation |
|---|---|---|
| `security-guidance` appelle des modèles `claude-opus-5-5`/`claude-sonnet-5-5` par défaut et installe `claude-agent-sdk` sans version au SessionStart | **élevée** | décider de `SECURITY_REVIEW_MODEL=deepseek-flash` et `SG_AGENTIC_MODEL=deepseek-flash` (changement de routage = accord utilisateur) ou désactiver le plugin ; épingler le SDK |
| `claude-mem` D5 : résolution du serveur MCP depuis `cwd` avant les caches via `node -e` non audité | **élevée** | maintenir désactivé ; corriger le résolveur, épingler 17.2.4, enregistrer l'installation, fournir Bun, tester en isolation |
| Changements de ce rapport non commités | **élevée** | faire relire puis committer explicitement (jamais `git add -A`) ; publication GitHub soumise à accord |
| Session concurrente | faible | son commit `06afb59` est poussé ; ne pas committer ses fichiers |
| `~/.claude/skills/synced/` non géré | moyenne | inventorier et supprimer ou intégrer au référentiel |
| `graphify` inutilisable sous Linux | moyenne | contribuer une branche POSIX en amont ou documenter Windows-only |
| Connexion de contrôle vers `api.anthropic.com` | faible | vérifier si `oauthAccount` peut être retiré ; ne pas changer le routage sans accord |
| Jeton absent hors shell interactif | faible | documenter le lanceur ; ne jamais l'écrire dans settings |
| Bits exécutables absents | faible | invoquer via `bash`/`node` (documenté) ou `git update-index --chmod=+x` si un exécutable direct est requis |
| CI sans matrice Windows | faible | ajouter `windows-latest` quand les Actions seront réactivées |

## 12. Écarts de configuration

État historique **avant** le déploiement du 2026-12-05 ; le déploiement les a résolus (`deploy --check` conforme).

| Élément | Dépôt (corrigé) | Déployé avant |
|---|---|---|
| `settings.json` | rendu `acceptEdits`, hooks, plugins 24, `CLAUDE_PROJECTS_ROOT` | ancien déployé, sans hooks, hash ≠ manifeste |
| `CLAUDE.md` | templaté, fragment Linux | Windows littéral |
| Hooks | enregistrés par la base | fichiers présents, non enregistrés |
| `claude-mem` | false, registre 17.2.4 non installé | false (déjà) |
| Catalogue modèles | rafraîchi 2026-12-05 | identique |
| Machine | `pc-guillaume` sans nom d'utilisateur | manifeste `linux-local` absent |

## 13. Actions restantes

1. **Déploiement live** : exécuté le 2026-12-05 (voir §14) ; `deploy --check` conforme ; à rejouer après toute modification.
2. **Observation 0001** : actionnée le 2026-12-05 après validation live.
3. **Décision utilisateur** : `Bash(python3 *)` serait le seul élargissement de permission proposé ; il a été retiré du rendu (refus de la règle et du classifieur) et reste à approuver si souhaité.
4. **Décision utilisateur** : `security-guidance` (modèle DeepSeek ou désactivation) — changement de routage non effectué sans accord.
5. **claude-mem** : ne pas réactiver avant les 7 prérequis du rapport de composants (résolveur littéral, version épinglée, installation enregistrée, Bun, test isolé, fournisseur, intégrité).
6. **Commit/push** : non effectués par cette session ; publication GitHub soumise à confirmation utilisateur.
7. **Windows** : valider l'exécution réelle sur un poste Windows.
8. **Optionnel** : planifier la revue task-observer (aucun scheduler enregistré).

## 14. Procédure de déploiement et de restauration

Procédure complète : `docs/runbooks/deploy.md`. Résumé :

```
# 1. Porte
CLAUDE_CONFIG_PYTHON=<python-avec-yaml> node tools/verify.mjs

# 2. Simulation
CLAUDE_CONFIG_DIR="$HOME/.claude" node tools/deploy.mjs \
  --target "$HOME/.claude" --os linux --profile developer \
  --with-hooks --with-agents --with-claude-md --with-rules --with-skills

# 3. Application (sauvegardes .bak-<horodatage> par fichier)
CLAUDE_CONFIG_DIR="$HOME/.claude" node tools/deploy.mjs \
  --target "$HOME/.claude" --os linux --profile developer \
  --with-hooks --with-agents --with-claude-md --with-rules --with-skills --apply

# 4. Contrôle
CLAUDE_CONFIG_DIR="$HOME/.claude" node tools/deploy.mjs \
  --target "$HOME/.claude" --os linux --profile developer \
  --with-hooks --with-agents --with-claude-md --with-rules --with-skills --check

# 5. Retour arrière settings
node tools/deploy.mjs --target "$HOME/.claude" --restore "$HOME/.claude/settings.json.bak-<horodatage>"
```

Les autres fichiers restaurés le sont depuis leur `.bak-<horodatage>` respectif. Le déploiement refuse un OS étranger et une cible différente de `CLAUDE_DIR`.

**Exécution du 2026-12-05 :** `deploye: settings.json (sauvegarde settings.json.bak-20261205T154159Z) + 62 artefact(s)` ; `--check` → `conforme: /home/memnoch/.claude` ; manifeste 5 hooks, 16 agents, 16 règles, 24 fichiers de skills, `CLAUDE.md` ; settings `acceptEdits`, 24 plugins actifs/9 désactivés, `claude-mem` false ; `CLAUDE.md` live avec 0 jeton non résolu et le fragment Linux. Les quatre hooks principaux ont été testés en pipe : refus checkpoint, refus no-script-edit, demande publish, refus secret-scan. Le premier `--apply` a été refusé par le classifieur à cause de `Bash(python3 *)` ; l'entrée a été retirée du référentiel avant un second `--apply` réussi.

## 15. Traçabilité

- Revue task-observer : `~/.claude/task-observer/skill-observations/reviews/2026-12-05/REVIEW.md`.
- Observations : `0001` (activation chemins étrangers), `0002` (déploiement live vs session concurrente).
- ADR : `docs/adr/ADR-0005-resolution-plateforme.md`.
- Runbook : `docs/runbooks/deploy.md`.
- Commit de la session concurrente : `06afb59`, poussé sur `origin/main` le 2026-12-05 (`a7a79fb..06afb59`). Les changements de ce rapport sont **non commités** dans l'arbre de travail.
