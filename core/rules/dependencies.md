# Dépendances — règles permanentes

- Préférer la bibliothèque standard ou une dépendance déjà présente. Toute nouvelle dépendance doit être justifiée (fonction, maintenance, licence, taille).
- Vérifier la provenance, la licence, la date du dernier release, les mainteneurs et le nombre de vulnérabilités connues avant d'ajouter.
- Épingler les versions et commiter le lockfile. Ne pas utiliser de plage ouverte en production.
- Inspecter les scripts d'installation (`postinstall`, `prepare`) avant d'installer un paquet non officiel ; les bloquer par défaut.
- Auditer après ajout ou mise à jour (`npm audit`, `pnpm audit`, `pip-audit`, `cargo audit`, selon l'écosystème) et traiter les résultats réels.
- Auditer aussi le niveau de patch du runtime/toolchain et les vulnérabilités appelées par l'outillage (govulncheck ou équivalent) — un gate vert ne prouve pas l'absence de CVE.
- Supprimer les dépendances inutilisées ; éviter les doublons de version et les arbres de dépendances profonds.
- Mises à jour : une par une, avec tests et changelog lu ; ne pas mettre à jour en masse sans vérification.
- Ne pas copier de code d'une dépendance sans respecter sa licence.
- Dépendance abandonnée : proposer un remplacement, ne pas la laisser sans décision explicite.

**Pré-vol avant livraison :** lockfile à jour, audit exécuté (ou « outil absent »), licences vérifiées, nouvelle dépendance justifiée, doublons signalés.
