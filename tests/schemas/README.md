# Tests des contrats

> **Navigation :** [README principal](../../README.md) · [Documentation](../../docs/README.md) · [Console web](../../ui/README.md)

```mermaid
flowchart LR
  S["Schémas CT-01..CT-05"] --> V["tests/schemas/validate.py"]
  V --> G["fixtures/good-*"]
  V --> B["fixtures/bad-*"]
  G --> R["attendu : accepté"]
  B --> R2["attendu : refusé"]
```

## Commande

L'interpréteur est celui résolu par `node tools/verify.mjs` (voir README) :
`CLAUDE_CONFIG_PYTHON`, puis `.venv` du dépôt, puis `python3`/`python`.

```
.venv/bin/python tests/schemas/validate.py
```

Windows : `.venv\Scripts\python tests/schemas/validate.py`.

Exécuter depuis la racine du dépôt. Code de sortie 0 si tout passe, 1 sinon.

## Outillage

`jsonschema` 4.25.1 (Draft 2020-12) et `PyYAML` 6.0.3, épinglés dans `requirements-dev.txt` ; les installer dans `.venv` (voir README). **Aucune dépendance n'est ajoutée au dépôt** : le test n'installe rien et ne fait aucun appel réseau.

## Ce que le test vérifie

1. **Méta-validation** : chaque schéma est lui-même valide au sens de la norme 2020-12.
2. **Instances réelles** : `core/settings/base.json`, chaque `core/agents/*.md`, `core/mcp/registry.json`, et `core/models/catalog.json` s'il existe.
3. **Rejets attendus** : chaque fixture de `fixtures/` doit être refusée. C'est la preuve que le schéma contraint réellement — un schéma permissif passerait la méta-validation sans rien garantir.

Les fixtures négatives couvrent : secret dans un bloc `env`, `permissionMode: bypassPermissions`, serveur stdio sans commande, fenêtre de contexte nulle.

## Limites déclarées

- Les vérifications de `format` (`uri`, `date-time`) dépendent des bibliothèques optionnelles de `jsonschema` ; si elles sont absentes, le format n'est pas contrôlé. Le test ne prétend pas le contraire.
- Le schéma de fragment autorise les clés Claude Code non listées (compatibilité ascendante) : une faute de frappe sur une clé non listée n'est pas détectée.
- La conformité d'un fragment au schéma ne prouve pas son effet réel ; seule une session Claude Code chargée avec le fichier le prouve.
