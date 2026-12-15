#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

if ! command -v node >/dev/null 2>&1; then
  echo "[build-apk] Error: Node.js is not installed or not in PATH." >&2
  exit 1
fi

exec node "$SCRIPT_DIR/scripts/build-apk.mjs" "$@"
