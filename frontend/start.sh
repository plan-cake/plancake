#!/bin/sh
set -e

# Reinstall node_modules only when package-lock.json or patches/ (applied by
# patch-package on install) has changed since the last install (e.g. after pulling or
# switching branches). `npm ci` installs exactly what the lockfile
# says and never modifies it. `npm install` could rewrite package-lock.json on your
# machine through the bind mount.
# Must match the hash command in the Dockerfile.
LOCK_HASH=$(cat package-lock.json patches/* | sha256sum | cut -d ' ' -f 1)
HASH_FILE=node_modules/.lockfile-hash

if [ "$(cat "$HASH_FILE" 2>/dev/null)" != "$LOCK_HASH" ]; then
  echo "package-lock.json or patches changed, reinstalling node_modules..."
  npm ci
  echo "$LOCK_HASH" > "$HASH_FILE"
else
  echo "node_modules is up to date with package-lock.json and patches."
fi

echo "Starting Next.js..."
exec npm run dev
