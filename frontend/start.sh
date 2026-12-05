#!/bin/sh
set -e

# Reinstall node_modules only when package-lock.json has changed since the last install
# (e.g. after pulling or switching branches). `npm ci` installs exactly what the lockfile
# says and never modifies it. `npm install` could rewrite package-lock.json on your
# machine through the bind mount.
LOCK_HASH=$(sha256sum package-lock.json | cut -d ' ' -f 1)
HASH_FILE=node_modules/.lockfile-hash

if [ "$(cat "$HASH_FILE" 2>/dev/null)" != "$LOCK_HASH" ]; then
  echo "package-lock.json changed, reinstalling node_modules..."
  npm ci
  echo "$LOCK_HASH" > "$HASH_FILE"
else
  echo "node_modules is up to date with package-lock.json."
fi

echo "Starting Next.js..."
exec npm run dev
