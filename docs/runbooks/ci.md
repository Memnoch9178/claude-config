# Runbook — protection de `main` et CI

## Vérifier l'état

```bash
gh api repos/Memnoch9178/claude-config/branches/main/protection
gh api repos/Memnoch9178/claude-config/actions/permissions
```

Une réponse `Branch not protected` est un défaut, pas un état acceptable.

## Appliquer la protection

```bash
gh api --method PUT repos/Memnoch9178/claude-config/branches/main/protection \
  --input - <<'JSON'
{
  "required_status_checks": {
    "strict": true,
    "contexts": ["validate (ubuntu-latest)"]
  },
  "enforce_admins": true,
  "required_pull_request_reviews": {
    "dismiss_stale_reviews": true,
    "require_code_owner_reviews": false,
    "required_approving_review_count": 0
  },
  "restrictions": null,
  "required_linear_history": false,
  "allow_force_pushes": false,
  "allow_deletions": false,
  "required_conversation_resolution": true,
  "lock_branch": false,
  "allow_fork_syncing": false
}
JSON
```

Le check requis correspond au job de matrice `validate (ubuntu-latest)`.
Windows reste informatif tant qu'il n'est pas qualifié.

> **Blocage du 2026-12-06 :** GitHub Actions refuse de démarrer les jobs
> (« account is locked due to a billing issue »). Ne pas armer le check requis
> tant que le compte n'est pas régularisé : il rendrait toutes les PR non
> fusionnables. La protection PR/force push/suppression reste active et la
> porte locale doit être exécutée avant toute fusion.

## Vérifier après application

```bash
gh api repos/Memnoch9178/claude-config/branches/main/protection \
  --jq '{checks:.required_status_checks.contexts, strict:.required_status_checks.strict, admins:.enforce_admins.enabled, force:.allow_force_pushes.enabled, delete:.allow_deletions.enabled}'
```

Attendu : `validate (ubuntu-latest)`, `strict=true`, `admins=true`,
`force=false`, `delete=false`.

## CI

- Workflow : `.github/workflows/validate.yml`.
- Actions épinglées par SHA, `permissions: contents: read`, checkout sans
  persistance des credentials, concurrence annulable, timeout 20 min.
- Étapes : audit des privilèges, `node tools/verify.mjs`, inventaire.
- Un échec de check requis bloque la fusion ; ne pas désactiver la protection
  pour fusionner. Corriger le check ou documenter une exception datée.
