# Sécurité — règles permanentes

- Ne jamais écrire de secret (clé, token, mot de passe, chaîne de connexion) dans un fichier versionné, un log, un message de commit ou une sortie de commande. Utiliser une variable d'environnement ou le gestionnaire de secrets du projet.
- Un secret ne passe jamais par un canal observable : aucun `get`/`show` qui l'imprime sur stdout, aucun argument de commande, aucun fichier temporaire en clair. L'outil qui détient le secret expose `status` (présence, sans valeur), `set` (saisie masquée) et `run` (injection dans l'environnement d'un consommateur autorisé).
- Passation d'un secret : jamais de gabarit `--token <TOKEN>` à substituer et coller dans un shell journalisé ou dans le chat. Invite hors bande (`Read-Host -AsSecureString`) ou gestionnaire de secrets, avec la consigne explicite de ne pas coller le token dans le chat. Lister les scopes requis avant le premier appel authentifié ; en cas d'exposition : révoquer, régénérer, mettre à jour les consommateurs.
- Avant de créer un credential, prouver son chemin de révocation par la commande ou l'écran réel, jamais par l'hypothèse de symétrie avec la création. Scope minimal, durée minimale, un credential par opération. Si la révocation exige un secret que l'agent ne détient pas, faire révoquer avant de créer. Le rapport final liste chaque credential créé et son statut de révocation.
- Avant le premier commit d'un dépôt, scanner l'arbre indexé pour des secrets (y compris les fichiers non ignorés) ; ne jamais lever l'ignore d'un template d'exemple (`!.env.example`) sans vérifier qu'il ne contient aucune valeur réelle.
- Un validateur écrit à la main est l'interprétation du contrat, pas le contrat : valider contre le schéma autoritatif, ou prouver l'équivalence sur des échantillons couvrant chaque mot-clé.
- Toujours valider les entrées aux frontières de confiance (HTTP, CLI, fichiers, IPC, files d'attente) : type, taille, encodage, liste blanche.
- Autorisation côté serveur, refus par défaut. Ne jamais faire reposer une décision d'accès sur l'interface ou sur un paramètre client.
- SQL : requêtes paramétrées ou ORM, jamais de concaténation de valeurs. Chemins : refuser `..`, normaliser, confiner à la racine autorisée.
- Sorties : échapper selon le contexte (HTML, shell, SQL, URL). Désactiver l'évaluation de contenu non fiable.
- Cryptographie : bibliothèques standard et algorithmes éprouvés ; jamais de crypto maison ; TLS vérifié ; mots de passe hachés avec un KDF lent.
- Dépendances : versions épinglées, lockfile commité, audit des vulnérabilités, pas de script d'installation non inspecté.
- Journaux : jamais de secret ni de donnée personnelle ; expurger avant écriture ; niveau et rotation maîtrisés.
- Fichiers temporaires : créer dans un dossier privé, permissions restrictives, supprimer après usage.
- Les hooks et les règles ne sont pas une frontière de sécurité : la frontière est le système de permissions et l'autorisation côté serveur.

**Pré-vol avant livraison :** chercher les secrets introduits, vérifier l'authentification et l'autorisation du chemin modifié, vérifier la validation d'entrée et l'échappement de sortie, citer ce qui n'a pas été testé.
