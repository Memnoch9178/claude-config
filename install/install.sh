#!/usr/bin/env bash
# Installateur Linux/WSL — delegue toute la logique a tools/lifecycle.mjs.
# Par defaut : simulation. Aucune elevation de privileges, aucun push.
set -euo pipefail
umask 077

SCRIPT_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)
ROOT=$(cd "$SCRIPT_DIR/.." && pwd -P)
APPLY=0
FROM_GITHUB=0
NO_PLUGIN=0
REF=""
PROFILE="developer"
TARGET=""
MACHINE=""
REPO_URL="${CLAUDE_CONFIG_REPO_URL:-https://github.com/Memnoch9178/claude-config.git}"
TMP_DIR=""

usage() {
  cat <<'EOF'
usage: install/install.sh [options]

  --apply            ecrit la configuration (sinon simulation)
  --no-plugin        n'installe pas le plugin GPLMS (installe par defaut)
  --from-github      clone le depot distant dans un repertoire temporaire
  --ref <ref>        branche ou tag a cloner (avec --from-github)
  --profile <nom>    profil de settings (defaut : developer)
  --machine <nom>    surcharge machine (facultatif)
  --target <dir>     repertoire cible (defaut : $CLAUDE_CONFIG_DIR ou ~/.claude)
  --help             cette aide

L'installateur delegue au cycle de vie : node tools/lifecycle.mjs.
Il ne fait aucun push, aucune elevation de privileges et n'installe pas
Claude Code lui-meme.
EOF
}

cleanup() {
  if [ -n "$TMP_DIR" ] && [ -d "$TMP_DIR" ]; then
    rm -rf "$TMP_DIR"
  fi
}
trap cleanup EXIT

while [ $# -gt 0 ]; do
  case "$1" in
    --apply) APPLY=1; shift ;;
    --no-plugin) NO_PLUGIN=1; shift ;;
    --from-github) FROM_GITHUB=1; shift ;;
    --ref) REF="${2:-}"; shift 2 ;;
    --profile) PROFILE="${2:-}"; shift 2 ;;
    --machine) MACHINE="${2:-}"; shift 2 ;;
    --target) TARGET="${2:-}"; shift 2 ;;
    --help|-h) usage; exit 0 ;;
    *) echo "install: option inconnue: $1" >&2; usage >&2; exit 2 ;;
  esac
done

for tool in node git python3; do
  if ! command -v "$tool" >/dev/null 2>&1; then
    echo "install: $tool requis" >&2
    exit 3
  fi
done

if [ "$FROM_GITHUB" -eq 1 ]; then
  TMP_DIR=$(mktemp -d "${TMPDIR:-/tmp}/claude-config-install.XXXXXX")
  echo "install: clonage de $REPO_URL"
  if [ -n "$REF" ]; then
    git clone --depth 1 --branch "$REF" "$REPO_URL" "$TMP_DIR/repo"
  else
    git clone --depth 1 "$REPO_URL" "$TMP_DIR/repo"
  fi
  ROOT="$TMP_DIR/repo"
fi

if ! command -v claude >/dev/null 2>&1; then
  echo "install: Claude Code absent du PATH ; l'installer d'abord" >&2
  if [ "$APPLY" -eq 1 ]; then
    exit 3
  fi
fi

TARGET="${TARGET:-${CLAUDE_CONFIG_DIR:-$HOME/.claude}}"
case "$(uname -s)" in
  MINGW*|MSYS*|CYGWIN*) OS_NAME=windows ;;
  *) OS_NAME=linux ;;
esac

echo "install: referentiel $ROOT, cible $TARGET, profil $PROFILE, os $OS_NAME, apply=$APPLY"

set +e
node "$ROOT/tools/lifecycle.mjs" doctor --repo "$ROOT" --target "$TARGET" --json
DOCTOR_STATUS=$?
set -e
if [ "$DOCTOR_STATUS" -eq 2 ]; then
  echo "install: diagnostic en erreur ; corriger avant de deployer" >&2
  exit 2
fi

DEPLOY_ARGS=(--root "$ROOT" --os "$OS_NAME" --profile "$PROFILE" --target "$TARGET")
if [ -n "$MACHINE" ]; then
  DEPLOY_ARGS+=(--machine "$MACHINE")
fi
if [ "$APPLY" -eq 1 ]; then
  DEPLOY_ARGS+=(--apply --with-hooks --with-agents --with-claude-md --with-rules --with-skills)
fi
node "$ROOT/tools/lifecycle.mjs" deploy "${DEPLOY_ARGS[@]}"

if [ "$APPLY" -eq 1 ] && [ "$NO_PLUGIN" -eq 0 ]; then
  PLUGIN_SOURCE="$ROOT"
  if [ "$FROM_GITHUB" -eq 1 ]; then
    PLUGIN_SOURCE="$REPO_URL"
  fi
  for PLUGIN_NAME in gplms headless-browser; do
    echo "install: installation du plugin $PLUGIN_NAME depuis $PLUGIN_SOURCE"
    if ! CLAUDE_CONFIG_DIR="$TARGET" node "$ROOT/plugins/gplms/scripts/lifecycle.mjs" \
      install --plugin "$PLUGIN_NAME" --source "$PLUGIN_SOURCE" --scope user --json; then
      echo "install: installation du plugin $PLUGIN_NAME echouee" >&2
      exit 2
    fi
  done
fi
