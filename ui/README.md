# claude-config-ui

<p align="center">
  <img src="../docs/assets/badges/version.svg" alt="Version 0.27.1" height="28">
  <img src="../docs/assets/badges/tests.svg" alt="184 tests sur 184" height="28">
  <img src="../docs/assets/badges/serverless.svg" alt="Interface sans serveur, zéro réseau" height="28">
</p>

Console web **mono-fichier**, sans backend, pour administrer la configuration
Claude Code produite par ce référentiel.

Le fichier `dist/claude-config-ui.html` contient le HTML, le CSS, le JavaScript,
les catalogues et les schémas. Il s'ouvre directement en `file://` et ne fait
aucune requête réseau. La CSP de la page bloque `connect-src`.

<p align="center">
  <a href="../docs/assets/ui/dashboard.png"><img src="../docs/assets/ui/dashboard.png" width="900" alt="Tableau de bord de claude-config-ui"></a>
</p>
<p align="center"><em>Tableau de bord : version, profil, santé, capacités et cible.</em></p>

## Sommaire

- [Installation en une commande](#installation-en-une-commande)
- [Fonctionnalités](#fonctionnalités)
- [Gestion des fichiers](#gestion-des-fichiers)
- [Sécurité](#sécurité)
- [Développement](#développement)
- [Architecture](#architecture)
- [Galerie](#galerie)
- [Limites](#limites)
- [Retour au README principal](../README.md)

## Installation en une commande

### Linux, macOS, WSL

```bash
curl -fsSL https://raw.githubusercontent.com/Memnoch9178/claude-config/main/install/install-ui.sh | bash
```

### Windows

```powershell
powershell -ExecutionPolicy Bypass -Command "irm https://raw.githubusercontent.com/Memnoch9178/claude-config/main/install/install-ui.ps1 | iex"
```

L'installateur :

1. télécharge `manifest.json` et `claude-config-ui.html` ;
2. vérifie la **version**, la **taille** et l'empreinte **SHA-256** ;
3. compare avec l'installation existante ;
4. ne réécrit rien si la version est identique (sauf `--force`) ;
5. conserve l'ancienne version avant une mise à jour ;
6. installe un lanceur dans le profil utilisateur ;
7. ouvre la page HTML.

Aucun `sudo`, aucun administrateur, aucun secret, aucune télémétrie.

```mermaid
sequenceDiagram
  autonumber
  actor U as Utilisateur
  participant G as GitHub raw
  participant I as install-ui
  participant B as Navigateur
  U->>G: télécharge le script
  G-->>U: install-ui.sh / .ps1
  U->>I: exécute
  I->>G: manifest + HTML
  G-->>I: version, taille, SHA-256
  I->>I: vérifie et compare
  alt version identique
    I-->>U: déjà installé
  else version différente
    I->>I: sauvegarde puis installe
  end
  I->>B: ouvre file://
  B-->>U: console
```

### Options

| Option | Effet |
|---|---|
| `--check` / `-Check` | Compare installé et distant, sans écrire. |
| `--dry-run` / `-DryRun` | Affiche les actions sans écrire. |
| `--force` / `-Force` | Réinstalle même si la version est identique. |
| `--uninstall` / `-Uninstall` | Retire l'installation et le lanceur. |
| `--clean` / `-Clean` | Retire les anciennes versions conservées. |
| `--no-open` / `-NoOpen` | N'ouvre pas le navigateur. |
| `--ref <ref>` / `-Ref` | Branche ou tag à télécharger. |
| `--base-url <url>` / `-BaseUrl` | Miroir ou base de test. |
| `--from <dir>` / `-From` | Utilise un artefact local (tests). |
| `--yes` / `-Yes` | Mode non interactif pour la désinstallation. |

Emplacements par défaut :

- Linux : `${XDG_DATA_HOME:-$HOME/.local/share}/claude-config-ui` et
  `${XDG_BIN_HOME:-$HOME/.local/bin}/claude-config-ui` ;
- Windows : `%LOCALAPPDATA%\claude-config-ui` et son lanceur `.cmd`.

## Fonctionnalités

| Vue | Contenu |
|---|---|
| Tableau de bord | Version, profil, OS, nombre d'artefacts, santé, cible, capacités. |
| Configuration | Édition des couches base/profil/OS/machine, contexte de poste, fusion, diagnostics, téléchargements. |
| Artefacts | Sélection des hooks, agents, règles, skills, `CLAUDE.md` et `settings.json`, aperçu et export. |
| Catalogue | 16 règles, 16 agents, 2 skills, 5 hooks, 8 serveurs MCP, 2 modèles et 18 placeholders. |
| Plugins | 33 plugins (24 actifs, 9 désactivés) et 6 marketplaces, avec dépôt, commandes et configuration. |
| Déploiement | Diff avec la cible, sauvegarde, écriture, vérification, restauration, désinstallation. |
| Maintenance | Manifeste, contrôle SHA-256, sauvegardes, nettoyage, diagnostic exportable. |
| À propos | Installation, sécurité, options et capacités du navigateur. |

## Gestion des fichiers

### Navigateurs Chromium (Chrome, Edge, Brave, Chromium)

L'API **File System Access** permet de choisir un dossier cible et de :

- lire les fichiers existants ;
- calculer un diff avant écriture ;
- sauvegarder les fichiers remplacés sous `claude-config-backups/<horodatage>/` ;
- écrire `settings.json`, `CLAUDE.md`, les hooks, agents, règles et skills ;
- écrire `settings.deploy-manifest.json` ;
- vérifier les empreintes ;
- restaurer une sauvegarde ;
- retirer un fichier ciblé avec sauvegarde et mise à jour du manifeste ;
- désinstaller uniquement les fichiers listés dans le manifeste.

Le déploiement direct refuse un OS cible différent du poste et un nom de dossier
qui ne correspond pas au dernier segment de `CLAUDE_DIR`. Ces garde-fous
reprennent ceux de `tools/deploy.mjs`.

La page ne peut pas exécuter de commande shell. Les opérations qui exigent
l'élévation, Docker, les services ou l'installation de Claude Code restent du
ressort de la CLI.

### Firefox et navigateurs sans File System Access

Le mode **export** reste disponible :

- génération d'un ZIP contenant les artefacts, `settings.deploy-manifest.json`,
  `deploy.sh` et `README-DEPLOY.md` ;
- téléchargement individuel de chaque fichier ;
- inspection complète des couches et des catalogues.

Pour le déploiement direct, ouvrir la page dans Chromium/Edge ou utiliser
`tools/deploy.mjs`.

```mermaid
stateDiagram-v2
  [*] --> SansCible
  SansCible --> CibleChoisie: showDirectoryPicker
  CibleChoisie --> Diff: lecture + comparaison
  Diff --> Sauvegarde: Appliquer
  Sauvegarde --> Ecriture: sauvegardes
  Ecriture --> Verification: manifeste + SHA-256
  Verification --> CibleChoisie: actualiser
  Verification --> Restauration: backup
  Restauration --> CibleChoisie
  Verification --> Desinstallation: fichier ciblé ou manifeste
  Desinstallation --> [*]
```

## Sécurité

- CSP : `default-src 'none'`, `connect-src 'none'`, `object-src 'none'`.
- Aucun appel réseau, aucun CDN, aucune police distante, aucune télémétrie.
- Les catalogues et schémas sont figés au build.
- Les chemins de déploiement sont normalisés ; `..`, chemins absolus et lecteurs
  Windows sont refusés.
- La désinstallation ne touche que les fichiers du manifeste.
- Les champs de contexte refusent les noms et motifs de secrets connus.
- Les secrets ne sont ni lus, ni stockés, ni journalisés.
- L'installateur vérifie la taille et le SHA-256 avant écriture.

## Développement

```bash
# Construire l'artefact et le manifeste
node ui/build.mjs

# Vérifier que ui/dist correspond aux sources
node ui/build.mjs --check

# Construire puis ouvrir
node ui/build.mjs --open

# Tests du moteur, de l'archive, du build et des installateurs
node --test tests/ui/*.test.mjs
```

Le build est déterministe : le HTML ne dépend pas de l'heure. Le manifeste
contient `version`, `bytes`, `sha256`, `entry`, `builtAt` et le commit source.

## Architecture

```mermaid
flowchart LR
  SRC["ui/src"] --> BUILD["ui/build.mjs"]
  BUILD --> HTML["claude-config-ui.html"]
  BUILD --> MAN["manifest.json"]
  HTML --> FS["File System Access"]
  HTML --> ZIP["Export ZIP"]
  HTML --> CAT["Catalogues embarqués"]
  FS --> TARGET["~/.claude ou cible choisie"]
  ZIP --> TARGET
```

```text
ui/
├── build.mjs              # génère le fichier unique et le manifeste
├── src/
│   ├── index.html         # template avec placeholders CSS/data/JS
│   ├── styles.css         # design system clair/sombre, responsive
│   ├── engine.mjs         # fusion, placeholders, validation, manifeste
│   ├── zip.mjs            # écriture ZIP "stored" sans dépendance
│   ├── app.js             # SPA, routes, FS Access, déploiement
│   └── data/plugins.json  # snapshot local des plugins/marketplaces
└── dist/
    ├── claude-config-ui.html
    └── manifest.json
```

## Galerie

<p align="center">
  <a href="../docs/assets/ui/config.png"><img src="../docs/assets/ui/config.png" width="49%" alt="Configuration des couches"></a>
  <a href="../docs/assets/ui/plugins.png"><img src="../docs/assets/ui/plugins.png" width="49%" alt="Plugins et marketplaces"></a>
</p>

<details>
<summary><strong>Voir le déploiement, la sécurité et la vue mobile</strong></summary>

<p align="center">
  <a href="../docs/assets/ui/deploy.png"><img src="../docs/assets/ui/deploy.png" width="49%" alt="Diff de déploiement"></a>
  <a href="../docs/assets/ui/about.png"><img src="../docs/assets/ui/about.png" width="49%" alt="Sécurité et installation"></a>
</p>
<p align="center">
  <img src="../docs/assets/ui/mobile.png" width="340" alt="Vue mobile">
</p>

</details>

## Limites

- Les plugins sont documentés depuis un instantané local ; ils ne sont pas
  installés par l'UI.
- Le déploiement direct dépend du navigateur et de la permission utilisateur.
- Les installateurs Windows n'ont pas été exécutés sur un hôte Windows dans la
  validation courante.
- Le manifeste UI n'est pas identique au manifeste CLI ; les deux permettent une
  désinstallation ciblée, mais ne se remplacent pas.
- L'UI ne remplace pas `node tools/verify.mjs` : les schémas, tests et scans de
  secrets restent la porte de référence.

---

[← README principal](../README.md) · [ADR-0007](../docs/adr/ADR-0007-interface-web-autonome.md) · [Guide de déploiement](../docs/runbooks/deploy.md)
