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
# The website's social preview tags name an absolute URL for link crawlers. They are
# site metadata, not game resources, so they stay out of the itch package.
grep -v -E '<meta (property|name)="(og:image|og:url|twitter:image)' "$ROOT/index.html" > "$STAGING/index.html"
cp "$ROOT/engine/"*.js "$STAGING/engine/"
cp -R "$ROOT/src/." "$STAGING/src/"
rm -f "$STAGING/src/sim/bots.js" "$STAGING/src/platform/debug.js" "$STAGING/src/platform/debug-main.js"
cp "$ROOT/assets/fonts/Tidegrip-Display.woff2" "$STAGING/assets/fonts/Tidegrip-Display.woff2"
for forbidden_file in \
  "$STAGING/debug-e2e.html" \
  "$STAGING/src/sim/bots.js" \
  "$STAGING/src/platform/debug.js" \
  "$STAGING/src/platform/debug-main.js"
do
  if [ -e "$forbidden_file" ]; then
    echo "developer harness file packaged: $forbidden_file" >&2
    exit 1
  fi
done
DEVELOPER_PATTERN='__jamHarnessStatus|__TG__|__tidegripDebug|bots\.js|debug\.js|debug-main\.js|debug-e2e\.html|edgeProvider|onRuntime|startAtZone|triggerHide|forceResults|forceGameOver|debugController|createExpertBot|createMediocreBot|\?debug|debug=1|URLSearchParams|location\.search'
if grep -R -n -E "$DEVELOPER_PATTERN" "$STAGING/index.html" "$STAGING/engine" "$STAGING/src" >/dev/null; then
  echo "developer harness reference found" >&2
  grep -R -n -E "$DEVELOPER_PATTERN" "$STAGING/index.html" "$STAGING/engine" "$STAGING/src" >&2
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
if unzip -Z1 "$OUT" | grep -E '(^|/)(bots\.js|debug[^/]*\.js|debug[^/]*\.html)$|^(tests|scripts|tools)(/|$)' >/dev/null; then
  echo "developer harness entry found in zip" >&2
  unzip -Z1 "$OUT" | grep -E '(^|/)(bots\.js|debug[^/]*\.js|debug[^/]*\.html)$|^(tests|scripts|tools)(/|$)' >&2
  exit 1
fi
SIZE=$(stat -f%z "$OUT" 2>/dev/null || stat -c%s "$OUT")
[ "$SIZE" -gt 0 ] || { echo "zip is empty" >&2; exit 1; }
[ "$SIZE" -le "$MAX_BYTES" ] || { echo "zip exceeds 5 MB: $SIZE" >&2; exit 1; }
unzip -l "$OUT"
unzip -l "$OUT" | awk 'NR>3 && $4 != "" {print $4}' | grep -E '(^/|\.\.)' && { echo "absolute or parent path in zip" >&2; exit 1; } || true
unzip -l "$OUT" | grep -q ' index.html$\|^.* index.html$' || { echo "root index.html missing" >&2; exit 1; }
cp "$OUT" "$ROOT/dist/tidegrip.zip"
echo "wrote $OUT ($SIZE bytes)"
