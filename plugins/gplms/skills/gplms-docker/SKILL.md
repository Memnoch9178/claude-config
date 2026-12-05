---
name: gplms-docker
description: This skill should be used when the user asks to "apply Docker persistence standards", "use bind mounts for container data", "remove named or anonymous Docker volumes", "write compose.yaml", "minimize Docker network exposure", or "synchronize .env and .env.example". It applies the GPLMS Docker, persistence and dotenv standards.
version: 0.1.0
---

# GPLMS — Docker, persistance et dotenv

## Persistance obligatoire

Toute donnée persistante d'un service est conservée sur l'hôte sous :

```text
./data/<nom-du-service>/**/*
```

Utiliser des **bind mounts**. Sont interdits par défaut :

- volumes Docker nommés persistants ;
- volumes anonymes persistants ;
- données importantes uniquement dans la couche d'écriture du conteneur.

Une exception indispensable doit être justifiée, documentée, limitée et
autorisée.

## Organisation

```text
data/
├── backend/
│   ├── config/
│   ├── storage/
│   ├── uploads/
│   ├── logs/
│   └── state/
├── database/
│   ├── config/
│   ├── database/
│   └── backups/
└── reverse-proxy/
    ├── config/
    ├── certificates/
    └── logs/
```

Créer les répertoires avant le démarrage, avec des permissions explicites.
L'initialisation est idempotente et n'écrase jamais une configuration
persistante existante.

## Compose

- `compose.yaml` est le nom privilégié ; ne pas renommer arbitrairement un
  fichier existant.
- Documenter le fichier Compose en son corps : projet, services, persistance,
  configuration, réseau, sécurité, exceptions.
- Syntaxe longue pour les bind mounts :

```yaml
services:
  backend:
    volumes:
      - type: bind
        source: ./data/backend/config
        target: /app/config
        bind:
          create_host_path: false
```

- Ne pas publier les ports internes ; passer par un reverse proxy, un tunnel ou
  un VPN. `expose` n'est pas un filtrage réseau.
- Interdire par défaut `network_mode: host`, les conteneurs privilégiés, les
  capacités excessives et le socket Docker monté.
- Ne créer que les réseaux nécessaires ; un réseau Docker interne n'est pas un
  pare-feu applicatif complet.

## Configuration persistante et dotenv

- Privilégier les fichiers persistants `./data/<service>/config/` aux variables
  d'environnement pour les paramètres fonctionnels.
- Maintenir `.env` et `.env.example`. Le modèle `.env.example` documente chaque
  variable : nom, type, obligation, défaut non sensible, source persistante,
  effets, redémarrage requis.
- Les variables optionnelles inutiles restent **commentées** dans `.env`.
- Les valeurs actives de `.env` correspondent au déploiement réel ; ne jamais
  inventer une valeur.
- Ne jamais versionner `.env`, les secrets, les bases actives, les journaux
  sensibles ou les sauvegardes sensibles.
- Synchroniser les **noms** de variables ; ne jamais afficher ni journaliser les
  valeurs.

## Validation

Utiliser la CLI pour les constats automatiques :

```bash
node "$CLAUDE_PLUGIN_ROOT/scripts/gplms.mjs" audit --json
node "$CLAUDE_PLUGIN_ROOT/scripts/gplms.mjs" validate --json
```

Constats couverts : volumes nommés, montages anonymes, bind hors `./data`,
`network_mode: host`, conteneur privilégié, ports publiés, variables `.env`
manquantes ou non documentées.

## Limites

Le parseur Compose de la CLI est volontairement minimal : il ne remplace pas
`docker compose config`, ne couvre pas toutes les formes longues ni les fichiers
de surcharge multiples. Toujours valider avec Docker Compose réel lorsque
disponible.
