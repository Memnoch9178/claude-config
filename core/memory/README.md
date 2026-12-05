# Contrat de mémoire (CT-05)

Un enregistrement porte **un** fait, **une** décision ou **une** hypothèse. Le schéma autoritatif est `record.schema.json`.

## Champs

| Champ | Règle |
|---|---|
| `id` | `a-z0-9` puis `a-z0-9-`, 8 à 64 caractères, stable |
| `scope` | `session`, `project`, `global`, `agent`, `shared` |
| `type` | `fact`, `decision`, `hypothesis` |
| `statement` | 10 à 4 000 caractères, autoportant |
| `source.kind` | `file`, `url`, `command`, `session`, `user`, `inference` |
| `confidence` | `verified`, `probable`, `unverified` |
| `hash` | SHA-256 du `statement` normalisé (espaces réduits, minuscules) |
| `supersedes` | id de l'enregistrement contredit, jamais une réécriture |
| `expiresAt` / `ttlSeconds` | fraîcheur ; l'un ou l'autre, pas les deux |

## Règles de confiance

- Un `fact` ne peut pas être `unverified` : un fait non vérifié est une hypothèse.
- Une `hypothesis` ne peut pas être `verified` : elle serait un fait.
- Une `decision` peut être `probable` (choix assumé sans preuve complète) ou `verified` (choix testé).

## Déduplication et contradiction

1. Avant écriture, calculer le `hash` du `statement` normalisé.
2. Hash identique dans la même portée → aucune écriture.
3. Même sujet, contenu différent → **nouvel** enregistrement avec `supersedes` pointant vers l'ancien. L'ancien n'est ni modifié ni supprimé.
4. Une contradiction non résolue reste visible : elle n'est jamais fusionnée silencieusement.

## Portées et stockage

| Portée | Support | Rétention |
|---|---|---|
| `session` | Contexte de session | Session |
| `project` | `~/.claude/projects/<projet>/memory/` | Indéfinie, revue trimestrielle |
| `global` | `claude-mem` | 12 mois glissants |
| `agent` | Mémoire d'agent (`memory` du frontmatter) | Durée de vie de l'agent |
| `shared` | `claude-mem`, groupe d'agents | 12 mois glissants |

## Ce que ce contrat ne fait pas

Il ne définit ni le moteur de recherche, ni le modèle d'embeddings. Il fixe la forme de l'enregistrement et les règles d'écriture ; le stockage et l'indexation relèvent de P5-04 et de la configuration de `claude-mem`.

## Validation

```
python3 tests/schemas/validate.py   # python sous Windows
```

Le test valide un enregistrement conforme et refuse une hypothèse marquée `verified`.
