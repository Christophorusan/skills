#!/bin/bash
# Double-click to open Oslo on this Mac. Starts Oslo (or reuses the one already running) and opens your workspace.
# Needs Node.js 20 or newer (https://nodejs.org). Your data stays in ~/Oslo-Crypto (or OSLO_CRYPTO_HOME) and is kept on every reopen.
DIR="$(cd "$(dirname "$0")" && pwd)"
for candidate in "$(command -v node)" /opt/homebrew/bin/node /usr/local/bin/node "$HOME/.volta/bin/node"; do
  if [ -n "$candidate" ] && [ -x "$candidate" ]; then NODE="$candidate"; break; fi
done
if [ -z "$NODE" ]; then
  echo "Oslo needs Node.js 20 or newer. Install it from https://nodejs.org, then double-click this file again."
  read -r -p "Press Return to close."
  exit 1
fi
# Inside an installed copy, keep using that copy. From the skill folder, use ~/Oslo-Crypto.
if [ -f "$DIR/.oslo.pid" ] || [ -d "$DIR/app/.oslo-data" ]; then HOME_DIR="$DIR"; else HOME_DIR="${OSLO_CRYPTO_HOME:-$HOME/Oslo-Crypto}"; fi
"$NODE" "$DIR/scripts/launch.mjs" --dir "$HOME_DIR" --open || { read -r -p "Oslo could not start. Press Return to close."; exit 1; }
echo
echo "You can close this window. Oslo keeps running in the background."
