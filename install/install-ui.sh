#!/usr/bin/env bash
# Installateur de la console claude-config-ui.
#
# Une seule commande :
#   curl -fsSL https://raw.githubusercontent.com/Memnoch9178/claude-config/main/install/install-ui.sh | bash
#
# Le script est non privilégié : il installe dans le profil utilisateur, ne
# modifie pas le système, ne fait aucun push et ne supprime que ses propres
# fichiers. Il vérifie la version, la taille et l'empreinte SHA-256 avant
# d'écrire, puis ouvre la page HTML autonome.
set -euo pipefail

REPO_DEFAULT="Memnoch9178/claude-config"
REF="main"
BASE_URL=""
FROM=""
REPO=""
WITH_CLI=0
CHECK=0
DRY_RUN=0
FORCE=0
UNINSTALL=0
CLEAN=0
OPEN=1
YES=0

DATA_HOME="${XDG_DATA_HOME:-$HOME/.local/share}"
BIN_HOME="${XDG_BIN_HOME:-$HOME/.local/bin}"
INSTALL_DIR="$DATA_HOME/claude-config-ui"
LAUNCHER="$BIN_HOME/claude-config-ui"
HTML_NAME="claude-config-ui.html"
MANIFEST_NAME="manifest.json"

usage() {
  cat <<'EOF'
usage: install-ui.sh [options]

  --check              compare la version installée et la version distante
  --dry-run            affiche les actions sans écrire
  --force              réinstalle même si la version est identique
  --uninstall          retire l'installation et le lanceur
  --clean              retire les anciennes versions conservées
  --no-open            n'ouvre pas le navigateur
  --ref <ref>          branche ou tag à télécharger (défaut : main)
  --base-url <url>     base de téléchargement (tests ou miroir)
  --from <dir>         utilise un répertoire local contenant l'artefact
  --repo <dir>         dépôt claude-config pour le mode application/CLI
  --with-cli           télécharge le dépôt dans l'installation si --repo est absent
  --yes                mode non interactif pour les opérations destructives
  --help               cette aide

Installation par défaut :
  données : $XDG_DATA_HOME/claude-config-ui (ou ~/.local/share/claude-config-ui)
  lanceur : $XDG_BIN_HOME/claude-config-ui (ou ~/.local/bin/claude-config-ui)

Aucun sudo, aucun secret, aucune télémétrie.
EOF
}

die() {
  printf 'install-ui: %s\n' "$*" >&2
  exit 2
}

info() {
  printf 'install-ui: %s\n' "$*"
}

# Valeur d'une chaîne JSON simple, sans dépendance à jq.
json_string() {
  local key="$1" file="$2"
  sed -n "s/.*\"${key}\"[[:space:]]*:[[:space:]]*\"\([^\"]*\)\".*/\1/p" "$file" | head -n 1
}

json_number() {
  local key="$1" file="$2"
  sed -n "s/.*\"${key}\"[[:space:]]*:[[:space:]]*\([0-9][0-9]*\).*/\1/p" "$file" | head -n 1
}

sha256_file() {
  local file="$1"
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$file" | awk '{print $1}'
  elif command -v shasum >/dev/null 2>&1; then
    shasum -a 256 "$file" | awk '{print $1}'
  elif command -v openssl >/dev/null 2>&1; then
    openssl dgst -sha256 -r "$file" | awk '{print $1}'
  else
    die "aucun outil SHA-256 disponible (sha256sum, shasum ou openssl)"
  fi
}

fetch_artifact() {
  local name="$1" destination="$2"
  if [ -n "$FROM" ]; then
    [ -f "$FROM/$name" ] || die "artefact local absent: $FROM/$name"
    cp "$FROM/$name" "$destination"
    return 0
  fi
  local url="${BASE_URL%/}/$name"
  if command -v curl >/dev/null 2>&1; then
    curl -fsSL "$url" -o "$destination" || die "téléchargement impossible: $url"
  elif command -v wget >/dev/null 2>&1; then
    wget -qO "$destination" "$url" || die "téléchargement impossible: $url"
  else
    die "curl ou wget requis pour télécharger l'interface"
  fi
}

fetch_dist_support() {
  local name="$1" destination="$2" expected="$3"
  fetch_artifact "$name" "$destination"
  local actual
  actual="$(sha256_file "$destination")"
  if [ "$actual" != "$expected" ]; then
    die "empreinte invalide pour $name: $actual, attendu $expected"
  fi
}

fetch_support() {
  local name="$1" destination="$2" expected="$3"
  local source_dir=""
  if [ -n "$FROM" ]; then
    if [ -f "$FROM/$name" ]; then
      source_dir="$FROM"
    elif [ -f "$FROM/../$name" ]; then
      source_dir="$FROM/.."
    else
      die "fichier de support introuvable: $FROM/$name (ou $FROM/../$name)"
    fi
    cp "$source_dir/$name" "$destination"
  else
    local support_base="${BASE_URL%/}"
    if [ "${support_base%/dist}" != "$support_base" ]; then
      support_base="${support_base%/dist}"
    fi
    local url="$support_base/$name"
    if command -v curl >/dev/null 2>&1; then
      curl -fsSL "$url" -o "$destination" || die "téléchargement impossible: $url"
    elif command -v wget >/dev/null 2>&1; then
      wget -qO "$destination" "$url" || die "téléchargement impossible: $url"
    else
      die "curl ou wget requis pour télécharger le support"
    fi
  fi
  local actual
  actual="$(sha256_file "$destination")"
  if [ "$actual" != "$expected" ]; then
    die "empreinte invalide pour $name: $actual, attendu $expected"
  fi
}

open_ui() {
  local html="$1"
  [ "$OPEN" -eq 1 ] || return 0
  if [ ! -f "$html" ]; then
    info "fichier absent, ouverture ignorée: $html"
    return 0
  fi
  if [ -n "${BROWSER:-}" ]; then
    "$BROWSER" "$html" >/dev/null 2>&1 &
    return 0
  fi
  if [ "$(uname -s 2>/dev/null || true)" = "Darwin" ] && command -v open >/dev/null 2>&1; then
    open "$html" >/dev/null 2>&1 &
    return 0
  fi
  if command -v xdg-open >/dev/null 2>&1 && { [ -n "${DISPLAY:-}" ] || [ -n "${WAYLAND_DISPLAY:-}" ]; }; then
    xdg-open "$html" >/dev/null 2>&1 &
    return 0
  fi
  if command -v wslview >/dev/null 2>&1; then
    wslview "$html" >/dev/null 2>&1 &
    return 0
  fi
  info "ouvrez manuellement: $html"
}

install_cli_repo() {
  [ "$WITH_CLI" -eq 1 ] || return 0
  if [ -z "$REPO" ]; then
    REPO="$INSTALL_DIR/repo"
  fi
  if [ -e "$REPO" ] && [ ! -d "$REPO" ]; then
    die "dépôt CLI invalide (fichier existant): $REPO"
  fi
  [ -d "$REPO" ] && return 0
  local repo_url="${CLAUDE_CONFIG_REPO_URL:-https://github.com/${REPO_DEFAULT}.git}"
  if command -v git >/dev/null 2>&1; then
    info "téléchargement du dépôt CLI: $repo_url ($REF)"
    git clone --depth 1 --branch "$REF" "$repo_url" "$REPO" || die "clone CLI impossible"
  elif command -v curl >/dev/null 2>&1 && command -v tar >/dev/null 2>&1; then
    local archive="$TMP_DIR/repo.tar.gz"
    curl -fsSL "https://github.com/${REPO_DEFAULT}/archive/${REF}.tar.gz" -o "$archive" ||
      die "téléchargement CLI impossible"
    mkdir -p "$TMP_DIR/repo-extract"
    tar -xzf "$archive" -C "$TMP_DIR/repo-extract" || die "extraction CLI impossible"
    local extracted
    extracted="$(find "$TMP_DIR/repo-extract" -mindepth 1 -maxdepth 1 -type d | head -n 1)"
    [ -n "$extracted" ] || die "archive CLI vide"
    mkdir -p "$(dirname "$REPO")"
    mv "$extracted" "$REPO"
  else
    die "--with-cli exige git, ou curl et tar"
  fi
}

write_launcher() {
  local html="$1"
  mkdir -p "$BIN_HOME"
  cat >"$LAUNCHER" <<EOF
#!/usr/bin/env bash
# claude-config-ui launcher
set -euo pipefail
INSTALL="$INSTALL_DIR"
HTML="$html"
PROJECT="\$PWD"
REPO=""
TARGET=""
if [ -f "\$INSTALL/repo.txt" ]; then IFS= read -r REPO < "\$INSTALL/repo.txt" || true; fi
if [ -f "\$INSTALL/target.txt" ]; then IFS= read -r TARGET < "\$INSTALL/target.txt" || true; fi
if [ -z "\$REPO" ] && [ -d "\$INSTALL/repo" ]; then REPO="\$INSTALL/repo"; fi

if [ ! -f "\$INSTALL/launch.mjs" ] || [ ! -f "\$HTML" ]; then
  printf 'claude-config-ui: application absente, installation...\\n' >&2
  if [ -n "\$REPO" ] && [ -f "\$REPO/install/install-ui.sh" ] && [ -d "\$REPO/ui/dist" ]; then
    bash "\$REPO/install/install-ui.sh" --force --no-open --yes --repo "\$REPO" --from "\$REPO/ui/dist" >&2
  else
    TMP_SCRIPT="\$(mktemp "\${TMPDIR:-/tmp}/claude-config-ui-bootstrap.XXXXXX")"
    if command -v curl >/dev/null 2>&1; then
      curl -fsSL "https://raw.githubusercontent.com/Memnoch9178/claude-config/main/install/install-ui.sh" -o "\$TMP_SCRIPT"
    elif command -v wget >/dev/null 2>&1; then
      wget -qO "\$TMP_SCRIPT" "https://raw.githubusercontent.com/Memnoch9178/claude-config/main/install/install-ui.sh"
    else
      printf 'claude-config-ui: curl ou wget requis pour installer l interface\\n' >&2
      exit 2
    fi
    bash "\$TMP_SCRIPT" --force --no-open --yes --with-cli >&2
    rm -f "\$TMP_SCRIPT"
  fi
  if [ -f "\$INSTALL/repo.txt" ]; then IFS= read -r REPO < "\$INSTALL/repo.txt" || true; fi
  if [ -f "\$INSTALL/target.txt" ]; then IFS= read -r TARGET < "\$INSTALL/target.txt" || true; fi
  if [ -z "\$REPO" ] && [ -d "\$INSTALL/repo" ]; then REPO="\$INSTALL/repo"; fi
fi

if [ ! -f "\$HTML" ]; then
  printf 'claude-config-ui: artefact absent: %s\\n' "\$HTML" >&2
  exit 1
fi
if command -v node >/dev/null 2>&1 && [ -f "\$INSTALL/launch.mjs" ]; then
  ARGS=(--daemon --html "\$HTML" --project "\$PROJECT")
  if [ -n "\$REPO" ]; then ARGS+=(--repo "\$REPO"); fi
  if [ -n "\$TARGET" ]; then ARGS+=(--target "\$TARGET"); fi
  exec node "\$INSTALL/launch.mjs" "\${ARGS[@]}" "\$@"
fi
if [ -n "\${BROWSER:-}" ]; then exec "\$BROWSER" "\$HTML"; fi
if [ "\$(uname -s 2>/dev/null || true)" = "Darwin" ] && command -v open >/dev/null 2>&1; then exec open "\$HTML"; fi
if command -v xdg-open >/dev/null 2>&1; then exec xdg-open "\$HTML"; fi
if command -v wslview >/dev/null 2>&1; then exec wslview "\$HTML"; fi
printf 'Ouvrir: %s\\n' "\$HTML"
EOF
  chmod 755 "$LAUNCHER"
}

while [ "$#" -gt 0 ]; do
  case "$1" in
    --check) CHECK=1 ;;
    --dry-run) DRY_RUN=1 ;;
    --force) FORCE=1 ;;
    --uninstall) UNINSTALL=1 ;;
    --clean) CLEAN=1 ;;
    --no-open) OPEN=0 ;;
    --with-cli) WITH_CLI=1 ;;
    --yes|-y) YES=1 ;;
    --ref)
      [ "$#" -ge 2 ] || die "--ref exige une valeur"
      REF="$2"
      shift
      ;;
    --ref=*) REF="${1#*=}" ;;
    --base-url)
      [ "$#" -ge 2 ] || die "--base-url exige une valeur"
      BASE_URL="$2"
      shift
      ;;
    --base-url=*) BASE_URL="${1#*=}" ;;
    --from)
      [ "$#" -ge 2 ] || die "--from exige un répertoire"
      FROM="$2"
      shift
      ;;
    --repo)
      [ "$#" -ge 2 ] || die "--repo exige un répertoire"
      REPO="$2"
      shift
      ;;
    --from=*) FROM="${1#*=}" ;;
    --help|-h)
      usage
      exit 0
      ;;
    *)
      die "option inconnue: $1 (voir --help)"
      ;;
  esac
  shift
done

if [ -z "$BASE_URL" ]; then
  BASE_URL="https://raw.githubusercontent.com/${REPO_DEFAULT}/${REF}/ui/dist"
fi

if [ "$UNINSTALL" -eq 1 ]; then
  if [ "$YES" -ne 1 ] && [ -t 0 ]; then
    printf 'Retirer %s et %s ? [y/N] ' "$INSTALL_DIR" "$LAUNCHER"
    read -r answer
    case "$answer" in
      y|Y|yes|YES) ;;
      *) info "désinstallation annulée"; exit 0 ;;
    esac
  elif [ "$YES" -ne 1 ]; then
    die "--uninstall exige --yes en mode non interactif"
  fi
  if [ "$DRY_RUN" -eq 1 ]; then
    info "simulation: retirerait $INSTALL_DIR et $LAUNCHER"
    exit 0
  fi
  if [ -f "$LAUNCHER" ] && grep -q "claude-config-ui launcher" "$LAUNCHER"; then
    rm -f "$LAUNCHER"
    info "lanceur retiré: $LAUNCHER"
  fi
  if [ -d "$INSTALL_DIR" ]; then
    rm -rf "$INSTALL_DIR"
    info "installation retirée: $INSTALL_DIR"
  else
    info "installation déjà absente: $INSTALL_DIR"
  fi
  exit 0
fi

if [ "$CLEAN" -eq 1 ] && [ "$CHECK" -eq 0 ]; then
  if [ "$DRY_RUN" -eq 1 ]; then
    info "simulation: retirerait $INSTALL_DIR/versions"
    exit 0
  fi
  if [ -d "$INSTALL_DIR/versions" ]; then
    rm -rf "$INSTALL_DIR/versions"
    info "anciennes versions retirées"
  else
    info "aucune ancienne version à retirer"
  fi
  [ -d "$INSTALL_DIR" ] || exit 0
  if [ "$UNINSTALL" -eq 0 ]; then
    info "installation conservée: $INSTALL_DIR"
    exit 0
  fi
fi

TMP_DIR="$(mktemp -d "${TMPDIR:-/tmp}/claude-config-ui.XXXXXX")"
cleanup() {
  rm -rf "$TMP_DIR"
}
trap cleanup EXIT INT TERM

fetch_artifact "$MANIFEST_NAME" "$TMP_DIR/$MANIFEST_NAME"
[ -s "$TMP_DIR/$MANIFEST_NAME" ] || die "manifeste vide"

REMOTE_VERSION="$(json_string version "$TMP_DIR/$MANIFEST_NAME")"
REMOTE_SHA="$(json_string sha256 "$TMP_DIR/$MANIFEST_NAME")"
REMOTE_BYTES="$(json_number bytes "$TMP_DIR/$MANIFEST_NAME")"
REMOTE_ENTRY="$(json_string entry "$TMP_DIR/$MANIFEST_NAME")"
REMOTE_SERVER_SHA="$(json_string serverSha256 "$TMP_DIR/$MANIFEST_NAME")"
REMOTE_LAUNCHER_SHA="$(json_string launcherSha256 "$TMP_DIR/$MANIFEST_NAME")"
REMOTE_PWA_MANIFEST_SHA="$(json_string pwaManifestSha256 "$TMP_DIR/$MANIFEST_NAME")"
REMOTE_PWA_SW_SHA="$(json_string pwaServiceWorkerSha256 "$TMP_DIR/$MANIFEST_NAME")"
REMOTE_PWA_ICON_SHA="$(json_string pwaIconSha256 "$TMP_DIR/$MANIFEST_NAME")"

[ -n "$REMOTE_VERSION" ] || die "manifeste sans version"
[ -n "$REMOTE_SHA" ] || die "manifeste sans empreinte sha256"
[ -n "$REMOTE_BYTES" ] || die "manifeste sans taille"
[ "$REMOTE_ENTRY" = "$HTML_NAME" ] || die "entrée inattendue: ${REMOTE_ENTRY:-absente}"

INSTALLED_VERSION=""
if [ -f "$INSTALL_DIR/$MANIFEST_NAME" ]; then
  INSTALLED_VERSION="$(json_string version "$INSTALL_DIR/$MANIFEST_NAME" || true)"
fi

if [ "$CHECK" -eq 1 ]; then
  if [ -z "$INSTALLED_VERSION" ]; then
    info "absent: aucune installation dans $INSTALL_DIR (distant: v$REMOTE_VERSION)"
    exit 1
  fi
  if [ "$INSTALLED_VERSION" = "$REMOTE_VERSION" ]; then
    info "à jour: installé v$INSTALLED_VERSION, distant v$REMOTE_VERSION"
    exit 0
  fi
  info "mise à jour disponible: installé v$INSTALLED_VERSION, distant v$REMOTE_VERSION"
  exit 1
fi

if [ "$DRY_RUN" -eq 1 ]; then
  if [ "$INSTALLED_VERSION" = "$REMOTE_VERSION" ] && [ "$FORCE" -eq 0 ]; then
    info "simulation: déjà installé v$INSTALLED_VERSION ; rien à faire"
  else
    info "simulation: installerait v$REMOTE_VERSION dans $INSTALL_DIR"
  fi
  exit 0
fi

if [ "$INSTALLED_VERSION" = "$REMOTE_VERSION" ] && [ "$FORCE" -eq 0 ]; then
  info "déjà installé: v$INSTALLED_VERSION dans $INSTALL_DIR"
  install_cli_repo
  if [ -n "$REPO" ] && [ -d "$INSTALL_DIR" ]; then
    printf '%s\n' "$REPO" >"$INSTALL_DIR/repo.txt"
    info "dépôt CLI mis à jour: $REPO"
  fi
  if [ "$OPEN" -eq 1 ]; then
    if [ -x "$LAUNCHER" ] && [ -f "$INSTALL_DIR/launch.mjs" ]; then
      "$LAUNCHER" || true
    else
      open_ui "$INSTALL_DIR/$HTML_NAME"
    fi
  fi
  exit 0
fi

fetch_artifact "$HTML_NAME" "$TMP_DIR/$HTML_NAME"
[ -s "$TMP_DIR/$HTML_NAME" ] || die "artefact HTML vide"

ACTUAL_BYTES="$(wc -c <"$TMP_DIR/$HTML_NAME" | tr -d '[:space:]')"
if [ "$ACTUAL_BYTES" != "$REMOTE_BYTES" ]; then
  die "taille inattendue: $ACTUAL_BYTES octets, attendu $REMOTE_BYTES"
fi
ACTUAL_SHA="$(sha256_file "$TMP_DIR/$HTML_NAME")"
if [ "$ACTUAL_SHA" != "$REMOTE_SHA" ]; then
  die "empreinte SHA-256 invalide: $ACTUAL_SHA, attendu $REMOTE_SHA"
fi

if [ -n "$REMOTE_SERVER_SHA" ] && [ -n "$REMOTE_LAUNCHER_SHA" ]; then
  fetch_support "bridge.mjs" "$TMP_DIR/bridge.mjs" "$REMOTE_SERVER_SHA"
  fetch_support "launch.mjs" "$TMP_DIR/launch.mjs" "$REMOTE_LAUNCHER_SHA"
fi
if [ -n "$REMOTE_PWA_MANIFEST_SHA" ] && [ -n "$REMOTE_PWA_SW_SHA" ] && [ -n "$REMOTE_PWA_ICON_SHA" ]; then
  fetch_dist_support "manifest.webmanifest" "$TMP_DIR/manifest.webmanifest" "$REMOTE_PWA_MANIFEST_SHA"
  fetch_dist_support "sw.js" "$TMP_DIR/sw.js" "$REMOTE_PWA_SW_SHA"
  fetch_dist_support "icon.svg" "$TMP_DIR/icon.svg" "$REMOTE_PWA_ICON_SHA"
fi

if [ -n "$INSTALLED_VERSION" ] && [ -d "$INSTALL_DIR" ]; then
  mkdir -p "$INSTALL_DIR/versions/$INSTALLED_VERSION"
  [ -f "$INSTALL_DIR/$HTML_NAME" ] && cp "$INSTALL_DIR/$HTML_NAME" "$INSTALL_DIR/versions/$INSTALLED_VERSION/$HTML_NAME"
  [ -f "$INSTALL_DIR/$MANIFEST_NAME" ] && cp "$INSTALL_DIR/$MANIFEST_NAME" "$INSTALL_DIR/versions/$INSTALLED_VERSION/$MANIFEST_NAME"
  info "ancienne version conservée: v$INSTALLED_VERSION"
fi

mkdir -p "$INSTALL_DIR"
cp "$TMP_DIR/$HTML_NAME" "$INSTALL_DIR/.$HTML_NAME.tmp.$$"
mv "$INSTALL_DIR/.$HTML_NAME.tmp.$$" "$INSTALL_DIR/$HTML_NAME"
cp "$TMP_DIR/$MANIFEST_NAME" "$INSTALL_DIR/.$MANIFEST_NAME.tmp.$$"
mv "$INSTALL_DIR/.$MANIFEST_NAME.tmp.$$" "$INSTALL_DIR/$MANIFEST_NAME"
if [ -f "$TMP_DIR/bridge.mjs" ] && [ -f "$TMP_DIR/launch.mjs" ]; then
  cp "$TMP_DIR/bridge.mjs" "$INSTALL_DIR/bridge.mjs"
  cp "$TMP_DIR/launch.mjs" "$INSTALL_DIR/launch.mjs"
fi
for asset in manifest.webmanifest sw.js icon.svg; do
  if [ -f "$TMP_DIR/$asset" ]; then
    cp "$TMP_DIR/$asset" "$INSTALL_DIR/$asset"
  fi
done
install_cli_repo
if [ -n "$REPO" ]; then
  printf '%s\n' "$REPO" >"$INSTALL_DIR/repo.txt"
else
  rm -f "$INSTALL_DIR/repo.txt"
fi
write_launcher "$INSTALL_DIR/$HTML_NAME"

info "installation: v$REMOTE_VERSION -> $INSTALL_DIR"
info "lanceur: $LAUNCHER"
if [ -x "$LAUNCHER" ] && [ -f "$INSTALL_DIR/launch.mjs" ] && [ "$OPEN" -eq 1 ]; then
  "$LAUNCHER" || open_ui "$INSTALL_DIR/$HTML_NAME"
else
  open_ui "$INSTALL_DIR/$HTML_NAME"
fi
