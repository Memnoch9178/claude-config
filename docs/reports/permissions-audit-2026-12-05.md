# Audit des permissions — 2026-12-05

- **Sources :** `core/settings/base.json`, profils `minimal`/`developer`/`autonomous`,
  `machines/pc-guillaume.json`, settings déployés dans `~/.claude/settings.json`
- **Portée :** règles `allow`/`ask`/`deny`, mode par défaut, répertoires additionnels,
  hooks et limites des mécanismes natifs
- **Statut :** audit ; aucune modification des settings appliquée par ce document

## État observé

| Élément | Sources du dépôt | Cible déployée |
|---|---|---|
| `defaultMode` | `auto` (base, `developer`, `autonomous`), `manual` (`minimal`) | `acceptEdits` |
| `disableBypassPermissionsMode` | `disable` | `disable` |
| `additionalDirectories` | `["C:/memnoch"]` | (voir settings rendus) |
| `allow` | 16 règles, dont `Bash(node *)`, `Bash(pnpm *)`, `Bash(python *)`, `Bash(py *)` | mêmes règles |
| `ask` | `git push`, `docker push`, `npm publish` | mêmes règles + `publish-gate` |
| `deny` | `.env`, `~/.ssh`, `~/.aws`, `~/.azure`, `~/.kube`, `~/.config/gh`, `~/.git-credentials`, `~/.npmrc`, `~/.docker/config.json`, `~/.claude/.credentials.json`, commandes destructives | même liste |

## Analyse

### 1. Mode par défaut

`acceptEdits` sur la cible est conforme à la demande de la mission. Les sources
du dépôt restent en `auto` : après fusion du travail de `memnoch-71`, elles
doivent être alignées. `auto` et `acceptEdits` ne sont pas des autorisations
générales d'exécution : les règles `allow`/`ask`/`deny` restent applicables,
mais une règle `allow` trop large revient à autoriser l'exécution arbitraire.

### 2. Règles d'exécution génériques

`Bash(node *)`, `Bash(python *)`, `Bash(py *)` et `Bash(pnpm *)` autorisent
l'exécution de code arbitraire, y compris un script qui lit des fichiers
sensible ou contacte le réseau. `Bash(npm run *)` et `Bash(npm test *)`
autorisent les scripts `package.json`, donc du code arbitraire par projet.
Ces règles rendent l'allowlist contournable : elles ne sont pas une frontière
de sécurité.

### 3. Répertoire additionnel Windows

`additionalDirectories: ["C:/memnoch"]` est inopérant sous Linux et propre à un
poste. Il doit être remplacé par une résolution dynamique (`CLAUDE_PROJECTS_ROOT`
ou l'équivalent) ou retiré.

### 4. `deny` de lecture et contournement

Les règles `Read(~/.ssh/**)`, `Read(~/.aws/**)`, etc. ne s'appliquent qu'à
l'outil `Read`. Un `Bash(node *)` autorisé peut lire ces mêmes fichiers avec
`fs.readFileSync`, les afficher ou les transmettre. Une restriction de lecture
n'est donc pas une protection complète tant qu'un interpréteur générique est
autorisé. Le `deny` reste utile contre les lectures directes accidentelles, pas
contre une exfiltration délibérée.

### 5. Hooks

- `publish-gate` transforme certaines actions externes en `ask` ; il ne couvre
  que les motifs connus et ne remplace pas une isolation.
- `secret-scan` inspecte le contenu des écritures ; il ne voit pas les lectures,
  les commandes réseau ni les sorties de processus.
- `checkpoint-gate` et `no-script-edit` sont des garde-fous de méthode, pas des
  frontières de sécurité.
- Un hook en échec doit rester fermé ; les tests d'entrées forgées existent pour
  les hooks livrés.

### 6. Isolation

Le profil `autonomous` active `blockReadsOutsideWorkingDirectories` et
`blockWritesOutsideWorkingDirectories`, mais aucune isolation système n'est
prouvée (runbook non testé sur le poste). Pour un travail autonome sur du code
non fiable, l'isolation par conteneur ou machine dédiée reste la seule barrière
solide.

## Risques

| Risque | Gravité | Preuve |
|---|---|---|
| Exécution arbitraire via `Bash(node *)`/`python *`/`pnpm *` | élevée | règles `allow` |
| Exfiltration de fichiers sensibles malgré `Read(...)` deny | élevée | contournement par interpréteur |
| Chemin additionnel Windows inopérant | faible | `C:/memnoch` |
| Scripts de projet exécutés via `npm run`/`npm test` | moyenne | règles `allow` |
| Dépendance à des hooks non testés sur toutes les plateformes | moyenne | README hooks |

## Recommandations

1. Aligner les sources sur `defaultMode: acceptEdits` et retirer
   `C:/memnoch` après la fusion des settings.
2. Remplacer les règles génériques par des règles étroites
   (`Bash(node tools/verify.mjs)`, `Bash(python3 -m pytest *)`, etc.) ou les
   déplacer en `ask`.
3. Ne pas présenter `deny Read(...)` comme une protection contre un interpréteur
   autorisé ; documenter la limite.
4. Réserver `Bash(*)`/interpréteurs larges au profil `autonomous`, et exiger une
   isolation conteneur pour ce profil.
5. Tester les hooks avec des entrées forgées sur les plateformes cibles ;
   conserver l'échec fermé.
6. Ajouter un contrôle `doctor` sur les règles larges (déjà présent :
   `permissions.broadAllow`) et sur `additionalDirectories`.

## Ce qui n'est pas prouvé

- Aucune tentative d'exfiltration réelle n'a été exécutée.
- L'isolation `--restricted`/conteneur n'a pas été testée.
- Les hooks n'ont pas été rejoués sur Windows.
