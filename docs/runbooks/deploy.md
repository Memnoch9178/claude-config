# Runbook — rendu, déploiement et retour arrière

Ce runbook décrit la procédure reproductible : le dépôt est la source de vérité,
`~/.claude` est un artefact déployé (ADR-0001, ADR-0005).

## 1. Prérequis

- Node.js (les outils utilisent `node:test`, `fetch`, `AbortSignal.timeout`).
- Python 3 avec `yaml` et `jsonschema` pour l'étape schémas. Sur un poste sans
  dépendances : créer `.venv` puis `python3 -m venv .venv && .venv/bin/python -m pip install -r requirements-dev.txt`, ou passer `CLAUDE_CONFIG_PYTHON`.
- Bash (Git Bash sous Windows) uniquement pour les scripts de skill ; les outils
  du référentiel sont en Node.

## 2. Porte de validation avant tout déploiement

```
node tools/verify.mjs
```

La porte exécute les schémas (31 contrôles), tous les tests découverts sous
`tests/` et le scan de secrets. Un code de sortie `2` signale une dépendance
absente ; `1` un échec réel. Ne pas déployer sur un échec.

## 3. Rendu et contrôle de dérive

```
node tools/render.mjs --os linux --profile developer --out /tmp/settings.json
node tools/render.mjs --os linux --profile developer --out /tmp/settings.json --check
```

Un rendu croisé (autre OS que le poste) exige le contexte complet :
`--home`, `--claude-dir`, `--projects-root`, `--temp`, `--node`, `--bash`,
`--python`. Sans ces valeurs, le renderer refuse le rendu.

## 4. Simulation de déploiement

```
CLAUDE_CONFIG_DIR="$HOME/.claude" node tools/deploy.mjs \
  --target "$HOME/.claude" --os linux --profile developer \
  --with-hooks --with-agents --with-claude-md --with-rules --with-skills
```

Sans `--apply`, rien n'est écrit : le script affiche les fichiers qui seraient
créés ou modifiés. `--target` doit correspondre au `CLAUDE_DIR` résolu ; sinon le
déploiement est refusé (les hooks et `CLAUDE.md` pointeraient vers un autre
répertoire que la cible).

## 5. Application

```
CLAUDE_CONFIG_DIR="$HOME/.claude" node tools/deploy.mjs \
  --target "$HOME/.claude" --os linux --profile developer \
  --with-hooks --with-agents --with-claude-md --with-rules --with-skills --apply
```

Chaque fichier existant est sauvegardé en `.bak-<horodatage>` avant écriture.
`settings.deploy-manifest.json` enregistre la version du référentiel, les
paramètres de rendu, le SHA-256 de `settings.json`, les hash des hooks, agents,
règles, skills et `CLAUDE.md`.

## 6. Vérification après déploiement

```
CLAUDE_CONFIG_DIR="$HOME/.claude" node tools/deploy.mjs \
  --target "$HOME/.claude" --os linux --profile developer \
  --with-hooks --with-agents --with-claude-md --with-rules --with-skills --check

jq '{mode:.permissions.defaultMode, hooks:(.hooks|keys), root:.env.CLAUDE_PROJECTS_ROOT}' "$HOME/.claude/settings.json"
grep -c '{{' "$HOME/.claude/CLAUDE.md"   # doit afficher 0
```

Contrôles attendus : `conforme`, `acceptEdits`, `SessionStart` et `PreToolUse`
présents, `CLAUDE_PROJECTS_ROOT` résolu, aucun jeton dans `CLAUDE.md`, et les
commandes de hook pointant vers `$HOME/.claude/hooks`.

## 7. Windows

Sur un poste Windows, exécuter les mêmes commandes avec `--os windows` (natif)
et, pour le poste principal, `--machine pc-guillaume`. La couche machine porte
`$platform.projectsRoot` et la statusline ; les hooks Git Bash et cc-safety-net
sont ajoutés à ceux de la base. Un déploiement `--os linux` depuis Windows est
refusé.

## 8. Retour arrière

- `settings.json` : `node tools/deploy.mjs --target "$HOME/.claude" --restore "$HOME/.claude/settings.json.bak-<horodatage>"`.
- Autres fichiers : chaque fichier remplacé a son `.bak-<horodatage>` à côté de
  lui ; restaurer par `cp` explicite, puis relancer `--check`.
- Le manifeste est supprimé par `--restore` de `settings.json`. Une restauration
  partielle doit être suivie d'un `--check` pour identifier les artefacts
  encore dérivés.

## 9. Limites connues

- Le déploiement ne supprime pas les fichiers non gérés par le référentiel
  (par exemple `~/.claude/skills/synced/`). Il ne les revendique pas non plus
  dans le manifeste.
- La validation runtime Windows n'est pas couverte par ce poste Linux : le rendu
  Windows est testé, l'exécution doit être vérifiée sur un poste Windows.
- Les hooks enregistrés s'appliquent aux sessions suivantes ; une session en
  cours peut nécessiter un rechargement de configuration ou un redémarrage.
- `checkpoint-gate` exige une ligne `décision:` dans `$CLAUDE_DIR/checkpoints.log`
  avant la première édition source d'une session.
