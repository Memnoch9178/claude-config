# ADR-0002 — Politique de modèles DeepSeek

- **Statut :** accepté
- **Date :** 2026-11-19
- **Artefact autoritatif :** `core/models/catalog.json` (contrat CT-04), vérifié contre l'API le 2026-11-19

## Contexte

Le catalogue réel expose deux modèles : `deepseek-flash` (contexte 1 048 576, sortie 393 216, texte + image) et `deepseek-v4-pro` (mêmes limites, texte seul). Les deux acceptent l'effort `low`, `high`, `max`, avec `high` par défaut. Tarifs hors heures pleines, par million de jetons : `deepseek-flash` 0,003 en cache touché, 0,15 en entrée, 0,60 en sortie ; `deepseek-v4-pro` 0,022, 0,66 et 1,98. En heures pleines, ces montants doublent.

L'API documente aussi un piège coûteux : tout nom commençant par `claude-opus` est facturé au prix Pro, même si l'intention était d'utiliser Flash.

## Décision

1. **Modèle de session :** `deepseek-flash[1m]`. C'est le modèle par défaut de `ANTHROPIC_MODEL`.
2. **Sous-agents :** `deepseek-flash` via `CLAUDE_CODE_SUBAGENT_MODEL`, sauf mention explicite dans le frontmatter de l'agent.
3. **`deepseek-v4-pro`** est réservé à `architect`, `reviewer`, `security-auditor` et aux arbitrages structurels. Son coût d'entrée est 4,4 fois celui de Flash.
4. **Effort :** `high` par défaut ; `max` pour les audits longs et les revues de sécurité ; `low` pour les tâches mécaniques. `xhigh` est ramené à `high` par le fournisseur.
5. **Aucun alias `opus`** ne doit atteindre l'API : `ANTHROPIC_DEFAULT_OPUS_MODEL` reste explicitement fixé à un modèle Flash.
6. **Repli :** `--fallback-model deepseek-flash` depuis Pro, et l'inverse. Il protège contre la surcharge d'un modèle, **pas** contre une panne du fournisseur : un repli inter-fournisseurs exige un second fournisseur, non tranché (Q2).
7. **Source unique du modèle :** le couple `ANTHROPIC_MODEL` / `ANTHROPIC_DEFAULT_*_MODEL`, jamais dupliqué par un `model` dans `settings.json`.

## Conséquences

**Positives :** coût maîtrisé, comportement déterministe, décision de modèle lisible par agent.

**Négatives :** le référentiel est lié au fournisseur DeepSeek ; un changement de fournisseur exige de revoir les identifiants de modèle dans les agents et les profils.

**Divergence connue :** la configuration actuelle du poste porte encore `"model": "fable[1m]"` dans `settings.json` en plus des variables d'environnement. La précédence relative de `model` et `ANTHROPIC_MODEL` n'est pas documentée ; la correction relève de la tâche P5-01 (source unique).

## Ce qui invaliderait cette décision

Un nouveau modèle, un changement tarifaire, une panne prolongée du fournisseur, ou la réponse à Q2 autorisant un second fournisseur.
