# Rapport final de conformité — industrialisation de claude-config

- **Date :** 2026-12-05
- **Branche :** `mission/industrialisation-2026-12-05`
- **Base :** `06afb59` ; commits de la mission : `4a804cb`, `2dbef25`, `62ba359` ; rapport publié avec la PR #1, fusionnée dans `main` (`c882ae8`)
- **État Git :** worktree isolé propre au moment de la rédaction ; publication en PR #1, fusionnée dans `main` par squash (`c882ae8`). L'arbre partagé et `~/.claude` n'ont pas été modifiés par la mission
- **Référentiel :** v0.24.0

## 1. Périmètre effectivement audité

- 161 fichiers suivis au commit de base, arborescence `core/`, `os/`, `machines/`,
  `tools/`, `tests/`, `docs/`, `install/`, workflows.
- Contrats et registres : settings à quatre couches, schémas CT-01 à CT-05,
  catalogue de modèles, registre MCP, hooks, agents, skills, ADR.
- Outils : renderer, déploiement, vérification, scan de secrets, sauvegarde
  mémoire, orchestrateur L2, superviseur.
- Installation locale observée en lecture seule : Claude Code 2.1.337, settings
  rendus Linux, 5 hooks enregistrés, plugins et caches.
- Task-observer 3.6.0 et journal d'observations.

## 2. État initial

| Élément | Valeur |
|---|---|
| Porte locale | 87/87 tests, 31 contrôles, 162 fichiers, 0 secret |
| Settings sources | `defaultMode: auto`, `additionalDirectories: ["C:/memnoch"]` |
| Chemins en dur | 18 occurrences dans 3 fichiers sources |
| MCP | `claude-mem` activé, non vérifié ; registre 15.17.0 |
| Claude Code | 2.1.337 observé ; manifeste `verifiedWith: 2.1.318` |
| Cycle de vie | aucun diagnostic, installateur ni interface unifiée |
| CI | workflow Linux uniquement, Actions inactives au niveau du compte |

## 3. Anomalies détectées et causes racines

| ID | Anomalie | Cause racine | État |
|---|---|---|---|
| AUD-001 | 18 chemins utilisateur en dur | import Windows non templaté dans `core/CLAUDE.md`, `machines/pc-guillaume.json`, hook | bloqué (rendu portable en cours dans une autre session) |
| AUD-002 | `auto` et `C:/memnoch` dans les sources | settings non alignés sur la cible `acceptEdits` | ouvert, propriété de la session settings |
| AUD-003 | exécution générique autorisée | `allow` contient `Bash(node *)`, `python *`, `py *`, `pnpm *` | ouvert, décision de politique |
| AUD-004 | MCP non vérifié activé | `claude-mem` résout `cwd/plugin` et `cwd` avant les caches | ouvert, risque accepté |
| AUD-005 | hooks non portables dans les sources | enregistrement dans la surcharge machine Windows uniquement | partiel |
| AUD-010 | manifeste de version obsolète | `verifiedWith` non réévalué depuis 2.1.318 | ouvert |
| AUD-011 | manifeste de déploiement incomplet | absence de commit source, architecture, machine, date de validation | ouvert |
| AUD-014/015 | Task-observer starter set et observation 0001 | bloc d'activation figé sur des chemins Windows | ouvert/bloqué |
| AUD-019 | désinstallation absente | aucun outil `uninstall` | ouvert |

Le détail et les preuves sont dans `docs/reports/audit-2026-12-05.md` et le
registre `docs/tracking/registry.md`.

## 4. Décisions architecturales

- **ADR-0006** : résolveur d'environnement pur, diagnostic en lecture seule,
  CLI de cycle de vie mince, installateurs délégants.
- Aucun second moteur de rendu ou de déploiement : les outils existants restent
  autoritatifs.
- Aucune nouvelle dépendance.
- Aucun chemin utilisateur dans le nouveau code ; les chemins existants sont
  signalés, pas réécrits en secret.

## 5. Corrections et fonctionnalités

### Ajouté

- `tools/lib/environment.mjs` : OS, distribution, WSL, chemins XDG/Windows,
  exécutables, comparaison de chemins.
- `tools/lib/checks.mjs` + `tools/doctor.mjs` : 18 contrôles, sortie humaine ou
  JSON, codes 0/1/2, preuves de chemins expurgées (`<user>`).
- `tools/lifecycle.mjs` : `doctor`, `inventory`, `status`, `validate`, `render`,
  `deploy`, `backup`, `restore`, `secret-scan`, délégation sans duplication.
- `install/install.sh` et `install/install.ps1` : vérification des prérequis,
  diagnostic, déploiement en simulation par défaut, `--apply`/`-Apply` explicite,
  aucun `sudo`, aucun push, aucune installation de Claude Code.
- 34 tests : environnement (8), checks (10), cycle de vie (5), installateurs (3),
  portabilité (2), manifeste (3), workflow (3).
- Garde-fou de portabilité : seuls les trois fichiers de dette connus contiennent
  des chemins utilisateur ; toute nouvelle violation fait échouer la suite.
- Cohérence VERSION/manifeste/changelog/README et validation statique du workflow.
- Documentation : ADR-0006, guides installation Linux/Windows, cycle de vie,
  diagnostic, DeepSeek, audits permissions et MCP, registre de suivi.
- CI : matrice Ubuntu/Windows, `node tools/verify.mjs`, inventaire.

### Modifié

- `README.md`, `docs/README.md`, `tools/README.md`, `manifest.json`, `VERSION`,
  `CHANGELOG.md`, `.github/workflows/validate.yml`.

## 6. Fichiers

Le détail exhaustif est dans `git diff --stat 06afb59..62ba359` : 31 fichiers,
2 366 insertions, 16 suppressions. Ce rapport ajoute le 32e fichier.

## 7. Dépendances

Aucune dépendance nouvelle. `jsonschema==4.25.1` et `PyYAML==6.0.3` restent les
seules dépendances de validation.

## 8. Tests exécutés et résultats

| Commande | Résultat |
|---|---|
| `node tools/verify.mjs` au commit `62ba359` (worktree propre) | 121/121 tests, 31 contrôles, 186 fichiers, 0 secret, code 0 |
| Tests unitaires et d'intégration de l'incrément | 34/34 |
| `bash -n install/install.sh` | code 0 |
| `bash install/install.sh --help` | code 0 |
| Simulation `install.sh --target <mktemp>` | code 0, deploy en simulation, cible inchangée |
| `node tools/lifecycle.mjs inventory` | 16 règles, 16 agents, 2 skills, 5 hooks, 8 MCP, 2 modèles, 3 profils, 2 OS, 22 fichiers de test, 23 documents |
| `node tools/doctor.mjs --json --target ~/.claude` | 0 erreur, 5 avertissements, code 1 |

## 9. Preuves et limites

**Prouvé :** porte verte sur Linux, résolution Linux/WSL/Windows par tests,
diagnostic 18 contrôles, délégation du cycle de vie, installateurs syntaxiquement
valides et délégants, simulation sans écriture, garde-fou de chemins, cohérence
de version, matrice CI déclarée.

**Non prouvé :** exécution réelle de l'installateur avec `--apply`, installation
depuis GitHub (réseau), PowerShell 5.1 sur Windows, CI distante (Actions
inactives), appels DeepSeek facturables, revue sémantique des 16 règles et 16
agents, starter set Task-observer, fermeture de l'observation 0001.

## 10. Risques résiduels

- `claude-mem` reste activé et non vérifié ; le détournement par `cwd` est
  documenté mais non corrigé.
- Les règles larges d'interpréteurs permettent l'exécution arbitraire et
  contournent les `deny Read`.
- Les sources contiennent encore des chemins Windows ; la cible Linux est plus
  avancée que le dépôt.
- La CI n'a pas été exécutée.
- L'installateur Windows n'a pas été exécuté.

## 11. Blocages

1. Le rendu portable de `CLAUDE.md`, les settings et les hooks sont modifiés
   simultanément par `memnoch-71` (non commité) ; les corriger dans cette branche
   créerait un conflit.
2. Windows et la CI distante ne sont pas disponibles.
3. La clé DeepSeek et les coffres de credentials ne doivent pas être lus ou
   écrits par l'agent sans accord explicite.
4. Les décisions de sécurité (désactiver claude-mem, réduire les règles larges)
   appartiennent à l'utilisateur.

## 12. Critères d'acceptation

| Critère | État | Justification |
|---|---|---|
| Architecture | partiel | responsabilités et contrats des nouveaux composants documentés ; la consolidation du rendu/settings reste au pair |
| Portabilité | partiel | nouveau code sans chemin utilisateur ; 3 fichiers sources hérités restent à corriger |
| Installation locale/GitHub | partiel | scripts livrés ; simulation Linux vérifiée ; `--apply`, GitHub et Windows non exécutés |
| NodeSource/npm | satisfait (détection) | `doctor` refuse le conflit ; installateur délègue |
| Claude Code / DeepSeek / acceptEdits | partiel | DeepSeek configuré, cible acceptEdits ; sources à aligner |
| Sécurité | partiel | aucun secret nouveau ; claude-mem et règles larges non corrigés |
| Task-observer | partiel | résolveur et garde-fou livrés ; starter set et observation 0001 non clos |
| Déploiement/dérive/sauvegarde | partiel | manifeste de dérive détecté ; restauration existante non rejouée en réel |
| Qualité/documentation | satisfait pour l'incrément | 34 tests, guides, audits, registre, limites explicites |

## 13. Commandes finales

```bash
# Installation depuis le depot local (Linux/WSL) — simulation sans --apply
bash install/install.sh --profile developer

# Installation depuis le depot local (Windows)
powershell -File install/install.ps1 -Profile developer

# Installation depuis GitHub (Linux/WSL)
CLAUDE_CONFIG_REPO_URL=https://github.com/Memnoch9178/claude-config.git \
  bash install/install.sh --from-github --ref <tag-ou-branche> --apply

# Installation depuis GitHub (Windows)
$env:CLAUDE_CONFIG_REPO_URL = "https://github.com/Memnoch9178/claude-config.git"
powershell -File install/install.ps1 -FromGitHub -Ref <tag-ou-branche> -Apply

# Diagnostic et conformite
node tools/lifecycle.mjs doctor --json
node tools/lifecycle.mjs validate

# Etat et inventaire
node tools/lifecycle.mjs status --json
node tools/lifecycle.mjs inventory

# Mise a jour (pas encore de sous-commande dediee)
git -C <depot> pull --ff-only
bash install/install.sh --apply --profile developer

# Restauration memoire (cible explicite obligatoire)
node tools/lifecycle.mjs restore <sauvegarde> --to <repertoire>

# Lancement
claude
```

**Clé DeepSeek :** aucune commande d'écriture de clé n'est fournie. Utiliser le
mécanisme d'authentification natif ou le coffre du système, sans coller la clé
dans un shell journalisé. `doctor` vérifie la présence sans lire la valeur
(AUD-021).

## 14. Prochaines actions

1. Fusionner le rendu portable et les settings de `memnoch-71`, puis relancer
   `doctor` et exiger 0 chemin utilisateur.
2. Décider la désactivation ou le correctif de `claude-mem` ; aligner le
   registre sur 17.2.4.
3. Réduire les règles `allow` génériques ou exiger une isolation pour le profil
   `autonomous`.
4. Exécuter `install.sh --apply` sur Linux et `install.ps1 -Apply` sur Windows ;
   consigner les preuves.
5. Débloquer la CI au niveau du compte et exécuter la matrice.
6. Revalider avec Claude Code 2.1.337 et mettre à jour `verifiedWith`.
7. Étendre le manifeste de déploiement (commit, architecture, machine, date,
   validation).
8. Créer les registres plugins/marketplaces et LSP.
9. Revue Task-observer du starter set et clôture de l'observation 0001 selon le
   protocole.
10. Concevoir la désinstallation contrôlée.

## 15. Consolidation du rendu portable (post-publication)

Le travail de la session `memnoch-71` a été commité sur
`peer/rendu-portable-2026-12-05` (`0c15432`) puis fusionné avec
l'industrialisation dans `integration/rendu-portable-2026-12-05` (`1bd1f97`).
Le conflit `tools/README.md` a été résolu en conservant les deux apports.
Référentiel consolidé : **v0.25.0**.

- Porte consolidée : **148/148 tests**, 31 contrôles, 198 fichiers, 0 secret.
- `doctor` : 0 erreur, 3 avertissements (version Claude Code 2.1.337 vs 2.1.318,
  règles d'exécution larges, dérive 0.23.1 → 0.25.0).
- Corrigés/atténués : chemins en dur, `acceptEdits`, hooks portables,
  `claude-mem` désactivé, registre MCP aligné sur 17.2.4.
- Détail : `docs/reports/integration-2026-12-05.md`.

## 16. Correctif de sécurité (0.25.1)

`tools/orchestrator/worker.mjs` : sous Windows, le prompt de tâche n'est plus
placé dans la ligne de commande `cmd.exe` ; il est écrit sur stdin, `shell` est
désactivé et les commandes personnalisées `.cmd`/`.bat` sont refusées. Cinq tests
de non-régression ; porte à **153 tests**. La vulnérabilité signalée sur le code
intégré est corrigée.
