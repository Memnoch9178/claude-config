# Orchestrateur L2

Orchestration locale, sur un seul poste. Pas de découverte de nœuds, pas de réseau : c'est le niveau L2 du plan, celui qui a du sens tant qu'il n'y a qu'une machine.

## État

| Élément | État |
|---|---|
| `queue.mjs` — file de tâches persistante | **fait** (P8-01) |
| `worker.mjs` — lanceur de workers | **fait** (P8-02), simulation par défaut |
| `cli.mjs` — `enqueue`, `status`, `run` | **fait** (P8-03) |
| `lock.mjs` — verrou inter-processus | **fait** (P8-03) |

## Modèle

Une tâche porte : `id`, `executionId`, `payload`, `priority`, `dependsOn`, `state`, `attempts`, `maxAttempts`, `owner`, `fencing`, `leaseUntil`, `result`, `error`.

États : `queued → leased → succeeded | failed`, plus `cancelled`.

## Invariants

1. **Fencing** — chaque prise incrémente le compteur ; une libération ne le remet jamais à zéro. Un `complete` ou `fail` avec un jeton périmé est refusé.
2. **Bail** — une tâche prêtée expire ; `reap()` la remet en file et **compte une tentative**.
3. **Dépendances** — une dépendance n'est satisfaite que par `succeeded`. Une dépendance échouée bloque la tâche sans la faire échouer elle-même.
4. **Bornage** — au-delà de `maxAttempts`, la tâche passe à `failed` et n'est plus réclamable.
5. **Persistance** — écriture atomique (fichier temporaire puis renommage). Une file corrompue est refusée, jamais réparée en silence.

## Limites déclarées

- **Mono-écrivain.** Deux processus qui écrivent le même fichier peuvent perdre une mise à jour. Le verrou inter-processus est l'objet de P8-03.
- **Pas d'exécution.** `queue.mjs` ne lance rien : c'est une structure d'état. Le lanceur de workers, et donc la consommation d'API, relèvent de P8-02.
- **Pas de nœud.** Aucune notion de machine distante ; c'est volontaire au niveau L2.

## Worker

```
node tools/orchestrator/worker.mjs --queue <fichier> --owner <nom> --once            # simulation
node tools/orchestrator/worker.mjs --queue <fichier> --owner <nom> --once --live     # execution reelle
```

`--live` est le seul mode qui lance un processus. Sans lui, la tâche est marquée `succeeded` avec `{dryRun: true}` — utile pour valider la file sans consommer d'API. Le prompt n'est jamais stocké dans le résultat ; la sortie est bornée à 64 Ko.

## CLI

```
node tools/orchestrator/cli.mjs enqueue --queue <f> --tasks <fichier.json>
node tools/orchestrator/cli.mjs status  --queue <f> [--json]
node tools/orchestrator/cli.mjs run     --queue <f> --owner <nom> --once [--live]
```

`status` est en lecture seule. `enqueue` et `run` prennent `<queue>.lock` ; `run` le tient pendant toute l'exécution, ce qui interdit deux workers sur la même file. Un verrou n'est volé que si son mtime dépasse le TTL.

## Tests

```
node --test tests/orchestrator/queue.test.mjs tests/orchestrator/worker.test.mjs \
  tests/orchestrator/lock.test.mjs tests/orchestrator/cli.test.mjs
```
