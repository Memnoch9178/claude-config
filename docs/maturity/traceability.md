# Matrice de traçabilité

Extrait représentatif : exigence → domaine → composant → contrat → test →
preuve → statut. Le registre `registry.json` porte les 43 domaines ; ce tableau
relie les exigences les plus critiques aux preuves disponibles.

| Exigence | Domaine | Composant | Contrat | Test | Preuve | Statut |
|---|---|---|---|---|---|---|
| Portabilité des chemins | PATHS | `tools/lib/platform.mjs`, `tools/lib/environment.mjs`, `tools/lib/template.mjs` | jetons `{{NOM}}` | `tests/tools/environment.test.mjs`, `tests/portability/` | `doctor` sans chemin en dur | M4 partiel |
| Interface web autonome | UI | `ui/dist/claude-config-ui.html`, `ui/build.mjs`, `ui/bridge.mjs`, `ui/launch.mjs`, `ui/src/pwa/`, `install/install-ui.sh`, `tools/undeploy.mjs`, `tools/supervisor/client.mjs` | ADR-0007, `ui/README.md` | `tests/ui/`, `tests/tools/undeploy.test.mjs`, `tests/supervisor/client.test.mjs` | `build --check`, 249/249 | M2 partiel |
| Navigateur headless natif | HEADLESS | `plugins/headless-browser/`, `core/rules/browser.md` | `plugin.json`, `browser.mjs` | `plugins/headless-browser/tests/` | `doctor` réel et parcours Chrome headless | M2 partiel |
| Désinstallation pilotée par manifeste | DEPLOY | `tools/undeploy.mjs` | `files[]` du manifeste | `tests/tools/undeploy.test.mjs` | check/apply, traversée refusée, fichiers hors liste préservés | M2 partiel |
| Fusion déterministe des settings | CONFIG | `tools/render.mjs` | CT-01 | `tests/render/render.test.mjs` | porte 249/249 | M3 partiel |
| Déploiement sauvegardé/atomique | DEPLOY | `tools/deploy.mjs` | manifeste de déploiement | `tests/deploy/deploy.test.mjs` | tests | M3 partiel |
| Déploiement transactionnel | DEPLOY | `tools/deploy.mjs` | journal + staging + rollback | `tests/deploy/deploy.test.mjs` | panne injectée, cible restaurée | M3 partiel |
| Restauration complète | BACKUP | `tools/deploy.mjs --restore-all`, `tools/undeploy.mjs --restore` | `files[]` + sauvegardes | `tests/deploy/deploy.test.mjs`, `tests/tools/undeploy.test.mjs` | tous les artefacts restaurés | M3 partiel |
| Sauvegarde vérifiée | BACKUP | `tools/mem-backup.mjs` | manifeste SHA-256 | `tests/tools/mem-backup.test.mjs` | tests | M3 partiel |
| Jeton de verrou non usurpable | CONCURRENCY | `tools/orchestrator/lock.mjs` | jeton de propriétaire | `tests/orchestrator/lock.test.mjs` | 5/5 tests | M3 partiel |
| Bail renouvelable | CONCURRENCY | `tools/orchestrator/queue.mjs`, `worker.mjs` | fencing + lease | `tests/orchestrator/queue.test.mjs` | 12/12 tests | M3 partiel |
| Prompt hors ligne de commande | WORKERS | `tools/orchestrator/worker.mjs` | `planCommand` | `tests/orchestrator/worker.test.mjs` | 10/10 tests | M3 partiel |
| Jeton superviseur hors URL | SUPERVISOR | `tools/supervisor/server.mjs` | `Authorization: Bearer` | `tests/supervisor/server.test.mjs` | 9/9 tests | M3 partiel |
| TLS hors boucle locale | SUPERVISOR | `tools/supervisor/server.mjs` | `--tls-cert/--tls-key` | `tests/supervisor/server.test.mjs` | HTTPS vérifié avec CA | M3 partiel |
| Secrets non versionnés | SECRETS | `tools/secret-scan.mjs`, hooks | motifs + exemptions | `tests/tools/secret-scan.test.mjs`, `tests/hooks/secret-scan.test.mjs` | 0 secret sur 292 fichiers ; marque hors fixture refusée | M2 partiel |
| Exécution générique réduite | PERMISSIONS | `core/settings/base.json`, `tools/lib/checks.mjs` | règles `ask` | `tests/tools/checks.test.mjs` | interpréteurs en `ask`, doctor vert | M3 partiel |
| Politique d'échec des hooks | HOOKS | `core/hooks/*.mjs`, `core/hooks/README.md` | entrée illisible → fail-closed | `tests/hooks/` | 4 hooks testés sur entrée illisible | M3 partiel |
| Hooks contractuels | HOOKS | `core/hooks/` | README + tests | `tests/hooks/` | tests | M3 partiel |
| Agents conformes | AGENTS | `core/agents/` | CT-02 | `tests/schemas/validate.py` | 16 agents validés | M3 partiel |
| MCP inventorié | MCP | `core/mcp/registry.json` | CT-03 | `tests/schemas/validate.py` | 8 serveurs | M2 partiel |
| Modèles décrits | MODELS | `core/models/catalog.json` | CT-04 | `tests/models/models.test.mjs` | 2 modèles | M3 partiel |
| CI reproductible | CI | `.github/workflows/validate.yml` | matrice Ubuntu/Windows | `tests/tools/workflow.test.mjs` | statique seulement | M1 déclaré |
| Plugin GPLMS | GPLMS | `plugins/gplms/`, `.claude-plugin/marketplace.json` | `plugin.json`, schémas | `plugins/gplms/tests/` | `claude plugin validate --strict`, installation isolée | M2 partiel |
| Documentation synchrone | DOCS | `docs/` | index | `tests/tools/manifest.test.mjs` | liens et version | M3 partiel |
| Maturité suivie | MATURITY | `docs/maturity/` | `registry.json` | revue manuelle | ce document | M1 |
