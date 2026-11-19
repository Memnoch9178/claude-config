# Console de supervision (MVP)

Serveur HTTP local, **lecture seule**, sans dépendance.

```
node tools/supervisor/server.mjs --port 7317
node tools/supervisor/server.mjs --queue <fichier> --port 7317
```

## Sécurité

| Contrôle | Comportement |
|---|---|
| Écoute | `127.0.0.1` par défaut |
| Hôte non loopback | **Refus de démarrer** sans `SUPERVISOR_TOKEN` |
| Jeton | `Authorization: Bearer <jeton>` ou `?token=` pour la page |
| Méthodes | Seul `GET` ; toute autre méthode renvoie 405 |
| Chemins | Aucun chemin arbitraire : référentiel et file configurée uniquement |
| Données | Aucun secret ; les sauvegardes sont décrites par nom, taille et date |

## Points d'entrée

| Route | Contenu |
|---|---|
| `GET /` | Page unique (santé, file, modèles, MCP, sauvegardes) |
| `GET /api/v1/health` | État, heure, version du référentiel |
| `GET /api/v1/queue` | Statistiques et résumé des tâches de la file configurée |
| `GET /api/v1/models` | Modèles du catalogue CT-04 |
| `GET /api/v1/mcp` | Serveurs du registre CT-03 (sans URL ni commande) |
| `GET /api/v1/backups` | Sauvegardes claude-mem et présence du manifeste |

## Limites déclarées

- **MVP fonctionnel**, pas la console complète : les 30 modules du plan sont ramenés à 5 panneaux. Les espaces Agents/Missions, Sécurité, Opérations, toujours annoncés dans le plan, ne sont pas encore servis.
- **Pas de TLS ni d'OIDC** : l'accès distant exige un tunnel (WireGuard/Tailscale) et un jeton. C'est P10-03, non fait.
- **Pas de passe de design formelle** : la page est fonctionnelle et responsive, mais `ui-design:design-screen` reste à exécuter avant la version complète.
- **Pas de mesure de performance** : aucune charge réelle n'a été exécutée.

## Tests

```
node --test tests/supervisor/server.test.mjs
```
