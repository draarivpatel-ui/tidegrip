#!/bin/sh
set -eu
SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
ROOT=$(CDPATH= cd -- "$SCRIPT_DIR/.." && pwd)
OUT="$ROOT/dist/tidegrip-itch.zip"
MAX_BYTES=5242880
command -v zip >/dev/null 2>&1 || { echo "zip is required" >&2; exit 1; }
command -v unzip >/dev/null 2>&1 || { echo "unzip is required" >&2; exit 1; }
STAGING=$(mktemp -d "${TMPDIR:-/tmp}/tidegrip-pack.XXXXXX")
trap 'rm -rf "$STAGING"' EXIT HUP INT TERM
mkdir -p "$STAGING/engine" "$STAGING/src" "$STAGING/assets/fonts"
cp "$ROOT/index.html" "$STAGING/index.html"
cp "$ROOT/engine/"*.js "$STAGING/engine/"
cp -R "$ROOT/src/" "$STAGING/src/"
rm -f "$STAGING/src/platform/debug.js" "$STAGING/src/platform/debug-main.js"
cp "$ROOT/assets/fonts/Tidegrip-Display.woff2" "$STAGING/assets/fonts/Tidegrip-Display.woff2"
if grep -R -n -E '__jamHarnessStatus|__TG__|__tidegripDebug|debug\.js|debug-main\.js|\?debug|debug=1' "$STAGING/index.html" "$STAGING/engine" "$STAGING/src" >/dev/null; then
  echo "developer harness reference found" >&2
  grep -R -n -E '__jamHarnessStatus|__TG__|__tidegripDebug|debug\.js|debug-main\.js|\?debug|debug=1' "$STAGING/index.html" "$STAGING/engine" "$STAGING/src" >&2
  exit 1
fi
if grep -R -n -E 'https?://|//cdn' "$STAGING/index.html" "$STAGING/engine" "$STAGING/src" >/dev/null; then
  echo "external network reference found" >&2
  grep -R -n -E 'https?://|//cdn' "$STAGING/index.html" "$STAGING/engine" "$STAGING/src" >&2
  exit 1
fi
mkdir -p "$(dirname -- "$OUT")"
rm -f "$OUT"
(cd "$STAGING" && zip -q -X -r "$OUT" . -x '.*' '*/.*')
[ -f "$OUT" ] || { echo "zip was not created" >&2; exit 1; }
SIZE=$(stat -f%z "$OUT" 2>/dev/null || stat -c%s "$OUT")
[ "$SIZE" -gt 0 ] || { echo "zip is empty" >&2; exit 1; }
[ "$SIZE" -le "$MAX_BYTES" ] || { echo "zip exceeds 5 MB: $SIZE" >&2; exit 1; }
unzip -l "$OUT"
unzip -l "$OUT" | awk 'NR>3 && $4 != "" {print $4}' | grep -E '(^/|\.\.)' && { echo "absolute or parent path in zip" >&2; exit 1; } || true
unzip -l "$OUT" | grep -q ' index.html$\|^.* index.html$' || { echo "root index.html missing" >&2; exit 1; }
cp "$OUT" "$ROOT/dist/tidegrip.zip"
echo "wrote $OUT ($SIZE bytes)"
