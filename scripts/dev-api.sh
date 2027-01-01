#!/bin/sh
# Local PHP API for `npm run dev` (Vite proxies /api to :8080).
# Uses .dev-data/ as the server's private data folder, seeded on first run from the
# git-ignored private/records.json, so local edits never touch the reference copy.
set -e
cd "$(dirname "$0")/.."
mkdir -p .dev-data
if [ ! -f .dev-data/records.json ]; then
  if [ -f private/records.json ]; then
    cp private/records.json .dev-data/records.json
    echo "Seeded .dev-data/records.json from private/records.json"
  else
    echo "No private/records.json: the map will show statuses only (no names)." >&2
    echo "Get records.json from the project owner and put it in private/." >&2
  fi
fi
CEMETERY_PRIVATE_DIR=.dev-data exec php -S localhost:8080 -t public
