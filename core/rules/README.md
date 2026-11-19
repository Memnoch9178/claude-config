# Modules de règles

16 modules. Les six règles communes — architecture, dépendances, documentation, performance, sécurité, tests — sont chargées en permanence ; les règles spécialisées se chargent sur les fichiers correspondants, conformément au `CLAUDE.md` global.

## Index

`docs/reference/rules-index.json` est généré par :

```
node tools/rules-index.mjs --out docs/reference/rules-index.json
```

L'index extrait le titre, les sections `##`, les libellés en gras et la taille de chaque module, puis signale les intitulés présents dans plusieurs fichiers.

## Constat structurel du 2026-11-19

- **0 section `##` partagée** entre modules.
- **1 libellé partagé** : « Pré-vol avant livraison », présent dans les six règles communes. C'est une convention cohérente — chaque domaine énonce ses propres contrôles — et non une duplication de contenu.

## Limite déclarée

L'outil signale un recouvrement **structurel**. Il ne détecte pas une contradiction sémantique : deux sections de même nom peuvent dire des choses différentes, et deux règles contradictoires peuvent porter des titres distincts. La revue sémantique reste manuelle et n'est pas terminée (P5-01 partiel).
