# Configuration DeepSeek

## Endpoint et modèles

La configuration par défaut cible l'API officielle compatible Anthropic :

```
ANTHROPIC_BASE_URL=https://api.deepseek.com/anthropic
ANTHROPIC_MODEL=deepseek-flash[1m]
```

Le catalogue `core/models/catalog.json` recense les identifiants vérifiés
(`deepseek-flash`, `deepseek-v4-pro`) et leurs capacités. Ne pas inventer
d'identifiant : `doctor` signale un modèle absent du catalogue.

## Authentification

- La clé n'est jamais versionnée, affichée ni journalisée.
- Préférer le mécanisme d'authentification natif ou un coffre système.
- Si une variable d'environnement est utilisée, la limiter au processus.
- `doctor` ne lit pas la valeur ; il signale seulement la présence d'un jeton
  dans `settings.json` ou l'environnement.
- Un `ANTHROPIC_API_KEY` présent en plus de DeepSeek est signalé comme risque de
  basculement.

## Non-basculement

- Aucun repli silencieux vers Anthropic ou un autre fournisseur.
- En cas d'indisponibilité DeepSeek, l'erreur doit être explicite.
- Le test `node tools/smoke.mjs --live` effectue un appel réel facturable ; il
  n'est jamais lancé par `doctor` ni par la porte de validation.

## Permissions

Le profil `developer` doit exposer `"defaultMode": "acceptEdits"` et
`"disableBypassPermissionsMode": "disable"`. `acceptEdits` ne vaut pas
autorisation générale d'exécuter n'importe quelle commande : les règles `allow`,
`ask` et `deny` restent applicables.

## Vérification

```bash
node tools/lifecycle.mjs doctor --json
node tools/lifecycle.mjs validate
```

Les appels d'inférence réels restent hors de la porte automatique.
