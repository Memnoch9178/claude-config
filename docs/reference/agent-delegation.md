# Protocole de délégation (P6-04)

## Quand déléguer

Déléguer quand la tâche est **indépendante**, **délimitée** et **vérifiable**. Faire soi-même quand c'est un ou deux appels d'outil, ou quand le résultat dépend du contexte déjà chargé.

## Règles de structure

| Règle | Valeur | Justification |
|---|---|---|
| Profondeur maximale | **2** (orchestrateur → sous-agent) | La plateforme autorise 3 ; la politique est plus stricte |
| Agents simultanés | **6** | La plateforme autorise 20 ; au-delà, le contexte et le coût croissent sans gain mesuré |
| Propriétaire de fichier | **un seul** par chemin | Observation 0102 : deux écritures concurrentes produisent des états transitoires faux |
| Vérification finale | **une seule**, après la dernière écriture du lot | Un test exécuté pendant qu'un autre agent écrit ne prouve rien |

## Contrat de retour

Chaque sous-agent rend :

```json
{
  "status": "done | partial | blocked",
  "artifacts": ["chemin"],
  "evidence": ["commande + sortie réelle"],
  "open_questions": ["..."],
  "risks": ["..."]
}
```

Un artefact sans preuve est renvoyé au sous-agent. Une question ouverte non déclarée est un défaut du retour.

## Interdictions

- Un sous-agent **ne dispatche pas** : la délégation reste au niveau de l'orchestrateur.
- Un agent en lecture seule n'a ni `Write`, ni `Edit`, ni `Bash`.
- Aucune escalade de permission : un sous-agent qui demande un droit qu'il n'a pas doit le signaler, jamais le contourner.
- Aucune écriture hors du périmètre de fichiers attribué.
- Les lectures Git/gh sont autorisées (ADR-0009). Les mutations distantes
  (`git push`, `gh pr merge`, `gh release`, `gh api` d'écriture) demandent une
  validation et restent couvertes par `publish-gate`. Les publications de
  paquets/conteneurs (`docker push`, `npm publish`, etc.) restent en `ask`.

## Modèles

`deepseek-v4-pro` pour la conception, la revue et la sécurité ; `inherit` pour les autres. Le coût d'entrée de `v4-pro` est 4,4 fois celui de Flash (ADR-0002).

## Conflits et reprises

1. Deux tâches veulent le même fichier → l'orchestrateur sérialise, il ne parallélise pas.
2. Un agent échoue → la tâche repasse en file (file d'orchestration, bail expiré, tentative comptée) ; au-delà de `maxAttempts`, elle passe à `failed` et remonte à l'humain.
3. Un résultat contredit un autre → l'orchestrateur arbitre en citant les preuves ; à défaut, la décision remonte à l'humain.
