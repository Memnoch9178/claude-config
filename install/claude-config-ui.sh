#!/usr/bin/env bash
# Installation en une commande de claude-config et de sa console graphique.
#
#   curl -fsSL https://raw.githubusercontent.com/Memnoch9178/claude-config/main/install/claude-config-ui.sh | bash
#
# Le script clone le dépôt, déploie la configuration, installe GPLMS depuis la
# marketplace GitHub, installe la console, puis l'ouvre depuis le répertoire
# courant. Aucun sudo, aucun secret, aucune télémétrie.
set -euo pipefail

REPO_DEFAULT="Memnoch9178/claude-config"
REPO_URL="${CLAUDE_CONFIG_REPO_URL:-https://github.com/${REPO_DEFAULT}.git}"
REF="main"
REPO_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/claude-config/repo"
TARGET="${CLAUDE_CONFIG_DIR:-$HOME/.claude}"
PROJECT_DIR="$PWD"
NO_PLUGIN=0
NO_OPEN=0
DRY_RUN=0
UI_FROM=""

usage() {
  cat <<'EOF'
usage: claude-config-ui.sh [options]

  --ref <ref>        branche ou tag du dépôt (défaut : main)
  --repo-dir <dir>   clone du dépôt claude-config
                     (défaut : $XDG_DATA_HOME/claude-config/repo)
  --target <dir>     cible de configuration (~/.claude par défaut)
  --no-plugin        n'installe pas GPLMS
  --no-open          n'ouvre pas la fenêtre graphique
  --ui-from <dir>    artefact UI local (tests)
  --dry-run          affiche les actions sans écrire
  --help             cette aide

Le répertoire courant devient le projet de référence de la console.
Aucun sudo, aucun secret, aucune télémétrie.
EOF
}

info() {
  printf 'claude-config-ui: %s\n' "$*"
}

warn() {
  printf 'claude-config-ui: %s\n' "$*" >&2
}

die() {
  printf 'claude-config-ui: %s\n' "$*" >&2
  exit 2
}

while [ "$#" -gt 0 ]; do
  case "$1" in
    --ref)
      [ "$#" -ge 2 ] || die "--ref exige une valeur"
      REF="$2"
      shift 2
      ;;
    --repo-dir)
      [ "$#" -ge 2 ] || die "--repo-dir exige une valeur"
      REPO_DIR="$2"
      shift 2
      ;;
    --target)
      [ "$#" -ge 2 ] || die "--target exige une valeur"
      TARGET="$2"
      shift 2
      ;;
    --ui-from)
      [ "$#" -ge 2 ] || die "--ui-from exige une valeur"
      UI_FROM="$2"
      shift 2
      ;;
    --no-plugin) NO_PLUGIN=1; shift ;;
    --no-open) NO_OPEN=1; shift ;;
    --dry-run) DRY_RUN=1; shift ;;
    --help|-h) usage; exit 0 ;;
    *) die "option inconnue: $1 (voir --help)" ;;
  esac
done

[ -n "$PROJECT_DIR" ] || die "répertoire courant introuvable"
[ -d "$PROJECT_DIR" ] || die "répertoire courant invalide: $PROJECT_DIR"

if [ "$DRY_RUN" -eq 1 ]; then
  info "simulation: clone $REPO_URL ($REF) dans $REPO_DIR"
  info "simulation: déploie la configuration vers $TARGET"
  if [ "$NO_PLUGIN" -eq 0 ]; then
    info "simulation: installe gplms@claude-config et headless-browser@claude-config depuis $REPO_URL"
  fi
  info "simulation: installe la console et ouvre le projet $PROJECT_DIR"
  exit 0
fi

for tool in node python3; do
  command -v "$tool" >/dev/null 2>&1 || die "$tool requis"
done

if [ -d "$REPO_DIR/.git" ]; then
  info "dépôt existant: $REPO_DIR"
  if [ -z "$(git -C "$REPO_DIR" status --porcelain 2>/dev/null || true)" ]; then
    if git -C "$REPO_DIR" fetch --depth 1 origin "$REF" >/dev/null 2>&1; then
      if ! git -C "$REPO_DIR" merge --ff-only FETCH_HEAD >/dev/null 2>&1; then
        warn "mise à jour du dépôt ignorée (FETCH_HEAD non fast-forward)"
      fi
    else
      warn "fetch impossible pour $REF ; dépôt local conservé"
    fi
  else
    warn "dépôt local modifié ; mise à jour ignorée"
  fi
elif [ -d "$REPO_DIR" ]; then
  [ -f "$REPO_DIR/install/install.sh" ] || die "répertoire non valide: $REPO_DIR"
  info "dépôt non-git conservé: $REPO_DIR"
else
  mkdir -p "$(dirname "$REPO_DIR")"
  if command -v git >/dev/null 2>&1; then
    info "clonage de $REPO_URL ($REF)"
    if ! git clone --depth 1 --branch "$REF" "$REPO_URL" "$REPO_DIR"; then
      die "clone impossible: $REPO_URL"
    fi
  else
    command -v curl >/dev/null 2>&1 || die "git ou curl requis pour cloner le dépôt"
    command -v tar >/dev/null 2>&1 || die "tar requis pour extraire le dépôt"
    TMP_REPO="$(mktemp -d "${TMPDIR:-/tmp}/claude-config-ui-repo.XXXXXX")"
    trap 'rm -rf "$TMP_REPO"' EXIT
    info "téléchargement de l archive $REF"
    curl -fsSL "https://github.com/${REPO_DEFAULT}/archive/${REF}.tar.gz" -o "$TMP_REPO/repo.tar.gz" ||
      die "téléchargement du dépôt impossible"
    tar -xzf "$TMP_REPO/repo.tar.gz" -C "$TMP_REPO" || die "extraction du dépôt impossible"
    EXTRACTED="$(find "$TMP_REPO" -mindepth 1 -maxdepth 1 -type d | head -n 1)"
    [ -n "$EXTRACTED" ] || die "archive de dépôt vide"
    mv "$EXTRACTED" "$REPO_DIR"
  fi
fi

[ -f "$REPO_DIR/install/install.sh" ] || die "dépôt invalide (install/install.sh absent): $REPO_DIR"
[ -f "$REPO_DIR/install/install-ui.sh" ] || die "dépôt invalide (install-ui.sh absent): $REPO_DIR"

info "déploiement de claude-config vers $TARGET"
export CLAUDE_CONFIG_DIR="$TARGET"
bash "$REPO_DIR/install/install.sh" --apply --no-plugin --target "$TARGET"

if [ "$NO_PLUGIN" -eq 0 ]; then
  if command -v claude >/dev/null 2>&1; then
    for PLUGIN_NAME in gplms headless-browser; do
      info "installation de $PLUGIN_NAME depuis $REPO_URL"
      CLAUDE_CONFIG_DIR="$TARGET" node "$REPO_DIR/plugins/gplms/scripts/lifecycle.mjs" \
        install --plugin "$PLUGIN_NAME" --source "$REPO_URL" --scope user --json >/dev/null
    done
  else
    warn "Claude Code absent ; plugins GPLMS et headless-browser non installés"
  fi
fi

UI_FROM="${UI_FROM:-$REPO_DIR/ui/dist}"
UI_ARGS=(--repo "$REPO_DIR" --no-open --yes --from "$UI_FROM")
info "installation de la console graphique"
bash "$REPO_DIR/install/install-ui.sh" "${UI_ARGS[@]}"

DATA_HOME="${XDG_DATA_HOME:-$HOME/.local/share}"
INSTALL_DIR="$DATA_HOME/claude-config-ui"
if [ -d "$INSTALL_DIR" ]; then
  printf '%s\n' "$TARGET" >"$INSTALL_DIR/target.txt"
  chmod 600 "$INSTALL_DIR/target.txt"
fi

BIN_HOME="${XDG_BIN_HOME:-$HOME/.local/bin}"
LAUNCHER="$BIN_HOME/claude-config-ui"
[ -x "$LAUNCHER" ] || die "lanceur absent: $LAUNCHER"

if [ "$NO_OPEN" -eq 0 ]; then
  (cd "$PROJECT_DIR" && "$LAUNCHER")
fi

info "installation terminée"
info "commande: claude-config-ui (projet de référence: $PROJECT_DIR)"
case ":$PATH:" in
  *":$BIN_HOME:"*) ;;
  *) warn "ajoutez $BIN_HOME au PATH pour utiliser claude-config-ui partout" ;;
esac
