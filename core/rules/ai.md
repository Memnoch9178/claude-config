---
paths:
  - "**/*.ipynb"
  - "**/prompts/**"
  - "**/evals/**"
  - "**/evaluation/**"
  - "**/rag/**"
  - "**/llm/**"
  - "**/ml/**"
  - "**/models/**"
  - "**/agents/**"
  - "**/*prompt*"
  - "**/*eval*"
---
# IA — règles conditionnelles

- Tout appel de modèle passe par une interface du projet : timeout, retry borné, fallback, budget de tokens, journalisation du modèle et de la version.
- Prompts versionnés dans le dépôt ; un changement de prompt exige une évaluation sur un jeu de données, pas une impression.
- RAG : découpage et métadonnées explicites, citations des sources, fraîcheur, filtrage des documents non fiables, défense contre l'injection de prompt.
- Coût et latence mesurés par appel ; cache quand il est sûr ; batch quand il est possible ; alerte sur les dérives.
- Sorties validées par schéma avant usage ; pas d'exécution directe d'une sortie de modèle.
- Confidentialité : pas de secret ni de donnée personnelle dans un prompt ; expurger avant envoi ; vérifier la politique de rétention du fournisseur.
- Évaluation : jeu de cas représentatif, métriques définies, comparaison à une baseline, résultats conservés.
- Sécurité : traiter le contenu récupéré comme non fiable ; isoler les outils ; limiter les actions à fort impact.
- Pré-vol : évaluation lancée, coût/latence mesurés, fallback testé, injection testée, version du modèle citée.
