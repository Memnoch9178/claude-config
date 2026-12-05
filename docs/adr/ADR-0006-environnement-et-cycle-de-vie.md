# ADR-0006 — Résolveur d'environnement, diagnostic et cycle de vie

- **Statut :** accepté
- **Date :** 2026-12-05
- **Artefacts autoritatifs :** `tools/lib/environment.mjs`, `tools/lib/checks.mjs`,
  `tools/doctor.mjs`, `tools/lifecycle.mjs`, `install/install.sh`, `install/install.ps1`

## Contexte

Le référentiel gère des configurations Windows et Linux, mais l'import v0 contient
des chemins absolus propres à un poste (`C:/Users/...`, `/home/...`) dans
`core/CLAUDE.md`, `machines/pc-guillaume.json` et un hook. Les outils existants
(`render.mjs`, `deploy.mjs`, `verify.mjs`, `mem-backup.mjs`) couvrent chacun un
domaine, mais il n'existe ni résolveur d'environnement commun, ni diagnostic
d'ensemble, ni interface de cycle de vie, ni installateur. Les scripts
d'installation devraient sinon dupliquer la logique entre Bash et PowerShell.

Une autre session travaille simultanément sur le rendu portable de `CLAUDE.md`,
la templatisation du renderer, les settings et les hooks. Ce changement ne doit
pas dupliquer ni contredire ce travail.

## Options

1. **Dupliquer l'installation dans Bash et PowerShell.** Rejeté : deux logiques
   divergentes, chemins et permissions recodés, tests impossibles à maintenir.
2. **Coder les chemins et les branches OS dans chaque outil.** Rejeté : la cause
   racine des chemins non portables resterait présente.
3. **Résolveur pur + diagnostic lecture seule + CLI mince + installateurs
   délégants.** Retenu : une seule résolution testable, aucun second moteur de
   rendu ou de déploiement, les outils existants restent autoritatifs.

## Décision

- `tools/lib/environment.mjs` résout la plateforme, la distribution, les chemins
  (XDG, Windows, WSL) et les exécutables. Toutes les entrées sont injectables ;
  aucun chemin utilisateur n'est codé.
- `tools/lib/checks.mjs` évalue des faits injectés et produit des constats
  `error` / `warning` / `ok` / `info`.
- `tools/doctor.mjs` collecte les faits en lecture seule et expose un rapport
  humain ou JSON ; codes de sortie 0/1/2.
- `tools/lifecycle.mjs` est l'interface unique et **délègue** à `verify.mjs`,
  `render.mjs`, `deploy.mjs`, `mem-backup.mjs` et `secret-scan.mjs`.
- `install/install.sh` et `install/install.ps1` se contentent de vérifier les
  prérequis, d'appeler le cycle de vie et de propager les codes de sortie. La
  simulation est le défaut ; `--apply`/`-Apply` est explicite.

## Conséquences

**Positives :** une résolution testable sur Linux et Windows sans hôte Windows ;
un diagnostic qui nomme les écarts connus (chemins, permissions, MCP, dérive) ;
une interface unique pour les opérations ; des installateurs courts et sans
duplication ; aucune dépendance nouvelle.

**Négatives :** un composant de plus à maintenir ; le diagnostic est en lecture
seule et ne prouve pas le fonctionnement réel de l'API DeepSeek ; il ne lit pas
les coffres de credentials ; l'installateur Windows n'a pas été exécuté.

**Risques et mitigation :** le rendu portable de `CLAUDE.md` reste la
responsabilité de la session qui le développe ; le doctor signale les chemins
en dur tant qu'ils existent, sans les corriger en secret. Le manifeste de
déploiement ne porte pas encore le commit source, l'architecture, la machine ni
la date de validation : le doctor le signale et le registre de suivi le
documente.

## Divergences avec l'implémentation

- Le renderer ne produit toujours que `settings.json` ; `CLAUDE.md` n'est pas
  rendu par ce dépôt à la date de l'ADR.
- `doctor` ne contacte jamais le fournisseur et ne vérifie pas les credentials
  hors `settings.json` et environnement immédiat.

## Ce qui invaliderait cette décision

Un moteur de rendu portable livré et validé qui rendrait le diagnostic redondant ;
ou un installateur système officiel qui couvrirait l'ensemble du cycle de vie.
