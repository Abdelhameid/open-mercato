#!/bin/sh
set -e

MARKER_FILE="${INIT_MARKER_FILE:-/tmp/init-marker/.seeded}"
INIT_COMMAND="${INIT_COMMAND:-yarn initialize}"
MIGRATE_COMMAND="${MIGRATE_COMMAND:-yarn db:migrate}"
SYNC_ROLE_ACLS_COMMAND="${SYNC_ROLE_ACLS_COMMAND:-yarn mercato auth sync-role-acls}"
ALREADY_INITIALIZED_PATTERN='Initialization aborted: found [0-9][0-9]* existing user\(s\) in the database\.'
CLI_NOT_FOUND_PATTERN='command not found: mercato'
SCRIPT_DIR=$(CDPATH= cd "$(dirname "$0")" && pwd)
USER_COUNT_SCRIPT="${USER_COUNT_SCRIPT:-${SCRIPT_DIR}/db-user-count.mjs}"

run_command_with_cli_recovery() {
  COMMAND="$1"
  LOG_FILE="$2"

  # `STATUS=$?` after a failed `if ...; then ...; fi` reads the compound statement's own
  # status, which POSIX defines as 0 — so every failure used to be reported as success and
  # a broken migration silently fell through to `yarn start`. Capture the status directly.
  STATUS=0
  sh -lc "${COMMAND}" >"${LOG_FILE}" 2>&1 || STATUS=$?

  if [ "${STATUS}" -eq 0 ]; then
    return 0
  fi

  if ! grep -Fq "${CLI_NOT_FOUND_PATTERN}" "${LOG_FILE}"; then
    return "${STATUS}"
  fi

  echo "Open Mercato CLI missing; running yarn install and retrying..."
  yarn install
  sh -lc "${COMMAND}" >"${LOG_FILE}" 2>&1
}

# Modules enabled after the database was first seeded declare new `defaultRoleFeatures`
# that existing tenants never received — `mercato init` applies them only at bootstrap.
# The sync command is idempotent, so run it after every migration and keep it non-fatal:
# a stale grant set must not block the container from starting.
sync_role_acls() {
  SYNC_LOG_FILE="$(mktemp)"

  if run_command_with_cli_recovery "${SYNC_ROLE_ACLS_COMMAND}" "${SYNC_LOG_FILE}"; then
    cat "${SYNC_LOG_FILE}"
  else
    echo "WARNING: role ACL sync failed; newly enabled modules may be inaccessible until it is run manually."
    cat "${SYNC_LOG_FILE}"
  fi

  rm -f "${SYNC_LOG_FILE}"
}

# The marker lives on the app storage volume while the users live in Postgres, so a
# replaced database inherits a marker that claims initialization already happened.
# Trust the database, not the file. A failed probe falls back to initialization,
# which aborts safely when users actually exist.
database_has_users() {
  PROBE_LOG_FILE="$(mktemp)"
  PROBE_STATUS=0
  node "${USER_COUNT_SCRIPT}" >"${PROBE_LOG_FILE}" || PROBE_STATUS=$?
  if [ "${PROBE_STATUS}" -ne 0 ]; then
    cat "${PROBE_LOG_FILE}"
    rm -f "${PROBE_LOG_FILE}"
    echo "WARNING: user-count probe failed (exit ${PROBE_STATUS}); falling back to initialization."
    return 2
  fi
  USER_COUNT="$(cat "${PROBE_LOG_FILE}")"
  rm -f "${PROBE_LOG_FILE}"
  case "${USER_COUNT}" in
    ''|*[!0-9]*)
      echo "WARNING: unexpected user-count probe output \"${USER_COUNT}\"; falling back to initialization."
      return 2
      ;;
  esac
  echo "Database user count: ${USER_COUNT}"
  if [ "${USER_COUNT}" -gt 0 ]; then
    return 0
  fi
  return 1
}

MARKER_PRESENT=0
if [ -f "${MARKER_FILE}" ]; then
  MARKER_PRESENT=1
fi

NEEDS_INIT=1
if [ "${MARKER_PRESENT}" -eq 1 ]; then
  echo "Initialization marker found; verifying the database still has users..."
  PROBE_RESULT=0
  database_has_users || PROBE_RESULT=$?
  if [ "${PROBE_RESULT}" -eq 0 ]; then
    NEEDS_INIT=0
  elif [ "${PROBE_RESULT}" -eq 1 ]; then
    echo "Database user count is 0; re-running full initialization."
  else
    echo "Could not confirm users in the database; running full initialization (it aborts safely when users exist)."
  fi
fi

if [ "${NEEDS_INIT}" -eq 1 ]; then
  if [ "${MARKER_PRESENT}" -eq 1 ]; then
    echo "Running full initialization..."
  else
    echo "First run: full initialization..."
  fi
  LOG_FILE="$(mktemp)"

  if run_command_with_cli_recovery "${INIT_COMMAND}" "${LOG_FILE}"; then
    cat "${LOG_FILE}"
    rm -f "${LOG_FILE}"
    mkdir -p "$(dirname "${MARKER_FILE}")"
    touch "${MARKER_FILE}"
    exit 0
  else
    STATUS=$?
    cat "${LOG_FILE}"

    if grep -Eq "${ALREADY_INITIALIZED_PATTERN}" "${LOG_FILE}"; then
      rm -f "${LOG_FILE}"
      echo "Initialization reported existing users; treating database as already initialized."
      echo "Running migrations..."
      RECOVERY_LOG_FILE="$(mktemp)"
      if run_command_with_cli_recovery "${MIGRATE_COMMAND}" "${RECOVERY_LOG_FILE}"; then
        cat "${RECOVERY_LOG_FILE}"
        rm -f "${RECOVERY_LOG_FILE}"
        sync_role_acls
      else
        RECOVERY_STATUS=$?
        cat "${RECOVERY_LOG_FILE}"
        rm -f "${RECOVERY_LOG_FILE}"
        exit "${RECOVERY_STATUS}"
      fi
      mkdir -p "$(dirname "${MARKER_FILE}")"
      touch "${MARKER_FILE}"
      exit 0
    fi

    rm -f "${LOG_FILE}"
    exit "${STATUS}"
  fi
fi

echo "Subsequent run: migrations only..."
LOG_FILE="$(mktemp)"

if run_command_with_cli_recovery "${MIGRATE_COMMAND}" "${LOG_FILE}"; then
  cat "${LOG_FILE}"
  rm -f "${LOG_FILE}"
  sync_role_acls
  exit 0
fi

STATUS=$?
cat "${LOG_FILE}"
rm -f "${LOG_FILE}"
exit "${STATUS}"
