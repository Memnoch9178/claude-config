# Validation — mission de maturité 0.26.0

- **Version :** 0.26.0
- **Base :** `03f0227`
- **Branche :** `mission/maturite-2026-12-05`
- **Environnement :** Debian 13, Node 24.23.0, Python 3.13.5, Claude Code 2.1.337

## Commandes et résultats

| Commande | Résultat |
|---|---|
| `node tools/verify.mjs` (baseline 0.25.1) | 153/153 tests, 31 contrôles, 198 fichiers, 0 secret, code 0 |
| `node --test tests/orchestrator/{lock,queue,worker}.test.mjs` | 26/26 tests |
| `node --test tests/supervisor/server.test.mjs` | 9/9 tests, dont HTTPS avec certificat vérifié |
| `node --test tests/deploy/deploy.test.mjs` | 13/13 tests, dont provenance et non-collision des sauvegardes |
| `node tools/verify.mjs` (après corrections) | **162/162 tests**, 31 contrôles, 206 fichiers, 0 secret, code 0 |
| `node tools/doctor.mjs --json --repo . --target ~/.claude` | 0 erreur, 3 avertissements, code 1 |
| `git diff --check` | aucune sortie |

## Corrections prouvées

- **Verrou** : jeton unique ; `release()` ne supprime que son propre verrou ; test d'un verrou remplacé par un autre propriétaire.
- **Bail** : `renew` vérifie propriétaire, fencing et expiration ; heartbeat dans le worker ; tests de renouvellement, propriétaire différent, bail expiré.
- **Prompts** : commande par défaut `claude` → prompt sur stdin sur Linux et Windows ; plus de prompt dans `argv` par défaut ; tests `planCommand`.
- **Superviseur** : jeton uniquement en en-tête ; `?token=` refusé ; HTTP non chiffré hors boucle locale refusé ; HTTPS testé avec un certificat auto-signé chargé comme CA (pas de désactivation de la vérification).
- **Déploiement** : sauvegardes avec suffixe UUID (deux déploiements successifs ne collisionnent plus) ; manifeste enrichi avec `sourceCommit`, `arch`, `nodeVersion` et `provenance` ; tests de non-collision et de provenance.

## Avertissements `doctor` restants

1. `claude.version` : 2.1.337 observé, manifeste 2.1.318.
2. `permissions.broadAllow` : `Bash(node *)`, `Bash(pnpm *)`, `Bash(python *)`, `Bash(py *)`.
3. `deploy.drift` : cible 0.23.1, dépôt 0.26.0.

## Non exécuté

- Windows natif, PowerShell, WSL.
- CI GitHub Actions (compte inactif).
- Docker (aucune image), benchmarks, tests de charge.
- `deploy --apply`, installation réelle, restauration réelle.
- Appel DeepSeek facturable.

## Limites

Les tests de concurrence utilisent une horloge injectée et des processus locaux ;
ils ne couvrent pas un changement d'horloge réel, une perte réseau ou un crash
de machine. Le superviseur est testé sur boucle locale et en HTTPS auto-signé,
pas derrière un proxy ou un OIDC réel. Les niveaux de maturité sont dans
`docs/maturity/registry.json`.
