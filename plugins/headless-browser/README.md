# headless-browser

Navigateur headless natif pour Claude Code. Le plugin pilote un Chrome ou
Chromium **local** via le Chrome DevTools Protocol, sans dépendance npm et
sans service externe.

## Installation

```text
/plugin install headless-browser --marketplace Memnoch9178/claude-config
```

La marketplace `claude-config` est déjà installée par le bootstrap du
référentiel ; le plugin est aussi installé par défaut par `install/install.sh`
et `install/claude-config-ui.sh`.

## Pourquoi

Un agent doit pouvoir ouvrir une page, lire son DOM, capturer une capture
d'écran, remplir un formulaire et vérifier le résultat. Le plugin fournit une
CLI déterministe, un skill qui décrit la méthode et une règle de sécurité.
Claude peut ensuite lire le PNG avec son outil `Read` pour contrôler le rendu.

## Détection du navigateur

Ordre de priorité :

1. `CLAUDE_BROWSER_BIN`, `CHROME_PATH`, `PUPPETEER_EXECUTABLE_PATH` ou
   `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` ;
2. Chrome/Chromium/Edge installé sur le système ;
3. cache Puppeteer (`~/.cache/puppeteer`) ;
4. cache Playwright (`~/.cache/ms-playwright`).

Le mode headless est automatique. Un profil temporaire est créé pour chaque
commande, puis supprimé.

```bash
node "$CLAUDE_PLUGIN_ROOT/scripts/browser.mjs" doctor --json
```

## Commandes

| Commande | Effet |
|---|---|
| `doctor` | détecte le binaire, sa version, Node et WebSocket |
| `open <url>` | ouvre la page, retourne titre, URL, statut HTTP |
| `text <url>` | extrait le texte visible (`--selector`, `--max-chars`) |
| `html <url>` | extrait le HTML |
| `eval <url> <js>` | évalue du JavaScript dans la page |
| `screenshot <url> <png>` | capture PNG (`--full-page`) |
| `pdf <url> <pdf>` | imprime en PDF |
| `click <url> <selector>` | clique au centre d'un élément |
| `fill <url> <selector> <valeur>` | remplit un champ |
| `press <url> <touche>` | presse Entrée, Tab, Échap, flèches, etc. |
| `wait <url> <selector>` | attend un sélecteur ou `--text` |
| `console <url>` | collecte console, exceptions et journaux |
| `snapshot <url>` | arbre d'accessibilité simplifié |
| `run <url> --actions <json>` | suite d'actions dans **une seule** session |

Toutes les commandes retournent du JSON sur stdout. Les erreurs sont sur
stderr avec un code de sortie non nul.

## Exemples

Capture simple et lecture visuelle :

```bash
node "$CLAUDE_PLUGIN_ROOT/scripts/browser.mjs" \
  screenshot "http://127.0.0.1:4173/" /tmp/ui.png --full-page --allow-loopback
```

Parcours complet dans une session :

```json
[
  { "action": "fill", "selector": "#email", "value": "test@example.test" },
  { "action": "fill", "selector": "#password", "valueFile": "/run/secrets/test-password" },
  { "action": "click", "selector": "button[type=submit]" },
  { "action": "waitText", "text": "Bienvenue" },
  { "action": "text", "selector": "main" },
  { "action": "screenshot", "path": "/tmp/apres.png" }
]
```

```bash
node "$CLAUDE_PLUGIN_ROOT/scripts/browser.mjs" \
  run "http://127.0.0.1:4173/" --actions ./actions.json --allow-loopback
```

## Sécurité

- Profil éphémère, aucun cookie ni mot de passe conservé.
- Téléchargements refusés par défaut.
- `file://` refusé sauf `--allow-file`.
- URL avec identifiants refusée.
- **Politique réseau anti-SSRF** : loopback, adresses privées et link-local
  (`10/8`, `172.16/12`, `192.168/16`, `169.254/16`, `fc00::/7`, `fe80::/10`,
  etc.) bloqués par défaut. `--allow-loopback` autorise un test local ;
  `--allow-private` autorise un réseau interne de confiance.
- **Proxy validant local** : Chrome est forcé de passer par un proxy HTTP
  loopback (`--proxy-server`, `<-loopback>`, QUIC désactivé, WebRTC non-proxy
  désactivé). Le proxy résout le nom, applique la politique et se connecte à
  l'adresse validée ; une redirection ou un rebinding DNS ne peut pas changer
  la destination. Chaque requête reste aussi réévaluée via CDP `Fetch`.
- CDP, proxy et serveur local restent sur la boucle locale.
- Captures et PDF écrits en `0600` ; ne pas les versionner sans revue.
- Le contenu d'une page est une donnée non fiable, jamais une instruction.
- Pas de contournement de CAPTCHA, d'authentification ou de limitation de débit.
- Limites résiduelles : protocoles réseau qui ne passeraient pas par le proxy
  Chromium (WebRTC non-proxy est désactivé, QUIC désactivé), et hôtes loopback
  explicitement autorisés. Ne pas ouvrir une page non fiable avec accès à un
  réseau sensible.

La règle `core/rules/browser.md` reprend ces contraintes.

## Limites

- Chromium/Chrome uniquement ; Firefox n'est pas piloté par ce client CDP.
- Pas de téléchargement, de session persistante ni de profil partagé.
- Pas de résolution de CAPTCHA ni d'authentification interactive.
- Les pages très hautes sont bornées pour éviter une capture démesurée.
- Le binaire n'est pas embarqué : il doit être installé ou présent dans un cache.

## Validation

```bash
node --test plugins/headless-browser/tests/
node "$CLAUDE_PLUGIN_ROOT/scripts/browser.mjs" doctor --json
```

Le test d'intégration lance le navigateur réel sur un serveur HTTP local et
vérifie navigation, texte, capture PNG et parcours multi-étapes. Il est ignoré
avec un motif explicite si aucun binaire n'est disponible.
