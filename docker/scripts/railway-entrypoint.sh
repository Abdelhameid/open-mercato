#!/bin/sh
set -e

# Railway entrypoint script
# Runs as omuser (non-root). Uses passwordless sudo for chown only.
# Uses /app/apps/mercato/storage (mounted volume) for both
# file attachments and the init marker to avoid needing two volumes.

# A configured REDIS_URL means shared infrastructure is available, but the
# strategy defaults are per-process (memory/memory/local): RBAC caches go stale
# between the web and worker processes, rate limits are not shared, and local
# queue jobs are lost on redeploy. Opt into the shared strategies only when
# Redis is actually present, so a deploy without it still boots.
if [ -n "${REDIS_URL:-}" ]; then
  export CACHE_STRATEGY="${CACHE_STRATEGY:-redis}"
  export RATE_LIMIT_STRATEGY="${RATE_LIMIT_STRATEGY:-redis}"
  export QUEUE_STRATEGY="${QUEUE_STRATEGY:-async}"
  export NEXT_PUBLIC_QUEUE_STRATEGY="${NEXT_PUBLIC_QUEUE_STRATEGY:-async}"
fi

STORAGE_DIR="/app/apps/mercato/storage"
MARKER_FILE="${STORAGE_DIR}/.initialized"

sudo chown -R omuser:omuser "${STORAGE_DIR}"

# One-time database wipe: set OM_FORCE_REINSTALL=true, deploy once, then DELETE the variable.
# It drops all data and re-seeds the superadmin from OM_INIT_SUPERADMIN_*.
INIT_COMMAND="yarn mercato init"
if [ "${OM_FORCE_REINSTALL:-}" = "true" ]; then
  echo "OM_FORCE_REINSTALL=true: wiping the database and re-initializing. Remove this variable after this deploy."
  INIT_COMMAND="yarn mercato init --reinstall"
  rm -f "${MARKER_FILE}"
fi
INIT_MARKER_FILE="${MARKER_FILE}" INIT_COMMAND="${INIT_COMMAND}" sh /app/docker/scripts/init-or-migrate.sh

exec yarn start
