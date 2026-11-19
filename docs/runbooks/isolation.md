# Runbook — isolation des exécutions

## Constat de départ

Sous **Windows natif, le bac à sable de Claude Code n'existe pas** : Bash et PowerShell s'exécutent sans isolation. Le sandbox natif est disponible sous macOS (Seatbelt) et sous Linux/WSL2 (bubblewrap + socat). Toute affirmation d'isolation sur ce poste passe donc par WSL2 ou un conteneur.

## Niveaux

| Niveau | Contexte | Commande | Protège de |
|---|---|---|---|
| 0 | Travail courant | session normale, allowlist | Rien de plus que les permissions |
| 1 | Contenu non fiable (page, document, dépôt inconnu) | `claude --restricted` | Commandes shell, WebFetch, fichiers hors répertoires de travail |
| 2 | Build ou test risqué | WSL2 `Ubuntu-22.04` + `sandbox.enabled` | Écritures hors workspace, réseau non autorisé |
| 3 | Dépendance ou binaire inconnu | conteneur jetable (devcontainer ou `docker run` sans socket) | Hôte, secrets de l'hôte, réseau de production |
| 4 | Binaire non vérifié | Windows Sandbox | Tout le poste |

## Niveau 1 — `--restricted`

Retire `Bash`, `PowerShell` et les autres outils d'exécution, ainsi que `WebFetch`, sauf demande explicite ; confine les outils de fichiers aux répertoires de travail ; refuse `bypassPermissions`. À utiliser pour **lire** un contenu non fiable, pas pour l'exécuter.

## Niveau 2 — WSL2

```
wsl -d Ubuntu-22.04
```

- Les fichiers Windows restent accessibles via `/mnt/c` : les permissions POSIX n'y sont pas appliquées. Copier le workspace dans le système de fichiers Linux pour un isolement réel.
- `sandbox.failIfUnavailable: true` fait échouer la session plutôt que d'exécuter non sandboxé — préférable quand l'isolation est la raison de la session.
- Le poste a WSL installé mais **arrêté** au 2026-11-19 ; aucune session n'a été testée.

## Niveau 3 — conteneur

- Monter `~/.claude` sur un volume et définir `CLAUDE_CONFIG_DIR` vers ce volume, sinon `.claude.json` est perdu.
- **Ne jamais monter le socket Docker de l'hôte** : il rend l'hôte accessible et annule l'isolation.
- Le pare-feu de sortie du devcontainer de référence exige `NET_ADMIN` et `NET_RAW`.
- `--dangerously-skip-permissions` est refusé en root.
- N'injecter que le secret nécessaire à la tâche ; pas de jeton de forge si le conteneur n'en a pas besoin.

## Niveau 4 — Windows Sandbox

Pour un binaire inconnu : l'exécuter dans Windows Sandbox, jamais sur le poste. Le dossier partagé doit être en lecture seule.

## Checklist avant une opération risquée

1. Le contenu est-il fiable ? Sinon, niveau 1 minimum.
2. La commande peut-elle écrire hors du workspace ? Si oui, niveau 2 ou 3.
3. Le conteneur voit-il le socket Docker ou un secret d'hôte ? Si oui, l'isolation est annulée.
4. La sortie est-elle récupérée par un canal contrôlé (fichier), et non par collage dans la session ?
5. Après la tâche : espace de travail supprimé, conteneur détruit, secret non persisté.

## Ce que ce runbook ne prouve pas

Aucun des niveaux 1 à 4 n'a été exécuté sur ce poste au 2026-11-19. Les commandes sont documentées, pas validées ici.
