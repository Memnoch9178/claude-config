# Architecture — règles permanentes

- Lire la structure et les conventions existantes avant d'ajouter du code ; suivre le style local plutôt qu'imposer un style générique.
- Séparer domaine, application et infrastructure. Les dépendances pointent vers le domaine, jamais l'inverse ; pas de cycle entre modules.
- Interfaces explicites aux frontières ; types de retour et d'erreur documentés. Éviter les `any`, les dictionnaires non typés et les effets de bord cachés.
- Modifications minimales et cohérentes : ne pas réécrire un module qui fonctionne, ne pas mélanger refactorisation et changement fonctionnel.
- Composition plutôt qu'héritage profond ; injection des dépendances externes (horloge, réseau, base) pour rendre le code testable.
- Erreurs : distinguer erreur attendue et défaut ; propager avec contexte ; ne jamais avaler une exception silencieusement.
- Configuration par environnement, pas de chemin, URL ou identifiant codé en dur.
- Décision non évidente : consigner une ADR courte dans le dépôt (contexte, options, décision, conséquences), pas seulement dans la conversation.
- Avant de déplacer ou renommer un symbole public : chercher ses consommateurs et ses tests, et mettre à jour les deux dans le même changement.
- L'inventaire d'impact d'un changement couvre les producteurs (schémas create/update, SQL, appels client, UI, doc) et pas seulement les lecteurs.
- Trier les diagnostics d'analyse statique par cause racine (fichier × règle × message normalisé) avant les sites individuels.
- Chaque champ requis d'une réponse a une source nommée (paramètre, corps, agrégat, valeur générée) ; sinon le contrat est défectueux.
- Une option dont le sens dépend d'un argument implicite : rendre la base explicite ou rejeter la forme ambiguë ; borner tout scan en profondeur et en temps.
- Une abstraction n'est un seam que si un chemin de production la traverse ; sinon l'étiqueter « déclaration seule ».
- Signature de routine = contrat public : un renommage de paramètre PostgreSQL exige DROP+CREATE avec les dépendants, prouvé sur une chaîne de migrations fraîche.
- Un fencing token ne redémarre jamais : libérer un lease = expirer, jamais supprimer le compteur ; test acquire→release→acquire rejetant l'ancien token.
- Une opération qui remplace l'état écrit son audit après le remplacement, depuis l'extérieur de l'état remplacé, et un test vérifie l'entrée.

**Pré-vol avant livraison :** cartographier les modules touchés, vérifier l'absence de cycle et de dépendance inversée, vérifier que les frontières et les contrats sont respectés, nommer ce qui n'a pas été vérifié.
