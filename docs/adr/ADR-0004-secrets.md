# ADR-0004 — Chemin des secrets

- **Statut :** accepté — 2026-11-19, arbitrage Q6
- **Constat :** P3-01, résolu le 2026-11-19

## Contexte

L'origine d'`ANTHROPIC_AUTH_TOKEN` était inconnue : absent de `HKCU\Environment`, de `HKLM`, des profils shell et des réglages VS Code. L'audit a établi qu'il est injecté par `~/Scripts/claude-switch.ps1` à partir de `~/.config/claude-switch/deepseek.key`, **chiffré DPAPI** et déchiffré en mémoire au lancement. Le jeton n'existe en clair que dans l'environnement du processus `claude`.

Quatre autres valeurs restent en clair dans `HKCU\Environment` : `API_KEY_SECRET`, `INITIAL_PASSWORD`, `JWT_SECRET`, `OMNIROUTE_KEY`, plus `REQUIRE_API_KEY`. Elles n'appartiennent pas à Claude Code.

## Décision

1. **Conserver le mécanisme DPAPI existant** pour le jeton DeepSeek. Une migration vers le Credential Manager serait latérale : les deux reposent sur DPAPI, à portée utilisateur. Elle ajouterait un composant sans réduire la surface.
2. **Ne jamais écrire le jeton** dans `settings.json`, dans le dépôt ou dans une ligne de commande. Le renderer l'interdit déjà par contrat (CT-01 refuse les noms de variables de secret dans `env`).
3. **Les quatre valeurs `HKCU` restent hors périmètre** : elles appartiennent à d'autres applications dont les consommateurs ne sont pas connus. Les déplacer sans inventaire casserait ces applications. Recommandation : chaque application migre vers son propre coffre ; à défaut, les traiter comme dette de sécurité documentée.
4. **Rotation** : la révocation se fait dans la console DeepSeek ; le nouveau jeton est réécrit dans `deepseek.key` par le script de stockage, jamais par un agent.

## Conséquences

- Le jeton est protégé au repos par DPAPI, à portée utilisateur : un autre compte Windows ne peut pas le déchiffrer, un processus du même utilisateur le peut — c'est vrai de tout coffre utilisateur.
- `claude-switch.ps1` reste le point d'injection unique ; il doit être revu si le fournisseur change.
- Les hooks et scripts du référentiel ne lisent jamais le jeton.

## Ce qui invaliderait cette décision

Un besoin de partage multi-machines (le fichier DPAPI est lié à la machine et à l'utilisateur), ou une politique exigeant un coffre d'entreprise.
