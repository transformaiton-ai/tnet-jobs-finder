#!/bin/sh
set -eu
src=$(CDPATH='' cd -- "$(dirname -- "$0")" && pwd)
node -e 'const [a,b]=process.versions.node.split(".").map(Number);process.exit(a>22||a===22&&b>=13?0:1)' || { echo "Install Node.js LTS (22.13+) from https://nodejs.org and rerun setup."; exit 1; }
dst="$HOME/.local/share/transformaiton/apps/tnet-jobs-finder"
mkdir -p "$dst" "$HOME/Desktop"
for f in start.mjs updater.mjs server.mjs model.mjs assistant.mjs native.mjs bridge.mjs import.mjs posting.mjs action.schema.json boards.json tnet.json package.json public scripts workflows README.md THIRD-PARTY.md; do cp -R "$src/$f" "$dst/"; done
launcher="$HOME/Desktop/TNet Jobs Finder.command"
printf '%s\n' '#!/bin/sh' 'exec node "$HOME/.local/share/transformaiton/apps/tnet-jobs-finder/start.mjs"' > "$launcher"
chmod +x "$launcher"
echo "Desktop launcher: $launcher"
node "$dst/start.mjs" >/dev/null 2>&1 &
