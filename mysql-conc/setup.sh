#!/usr/bin/env bash
# Phase 3G — isolated MySQL concurrency harness setup.
# Creates a throwaway mysqld instance (fresh datadir, TCP 127.0.0.1:33307)
# entirely inside the designated temp dir. Never touches the developer's
# existing Homebrew MySQL service/datadir or any pre-existing database.
set -euo pipefail

HARNESS_HOME="${MYSQL_CONC_HOME:-/private/var/folders/57/151mnn4x4gj0bf1fbk8657gw0000gn/T/opencode/mysql-conc}"
DATA_DIR="$HARNESS_HOME/data"
SOCKET="$HARNESS_HOME/mysql.sock"
PID_FILE="$HARNESS_HOME/mysqld.pid"
LOG_FILE="$HARNESS_HOME/mysqld.log"
PORT="${MYSQL_CONC_PORT:-33307}"
MYSQLD_BIN="$(command -v mysqld)"
MYSQL_BIN="$(command -v mysql)"
MYSQLADMIN_BIN="$(command -v mysqladmin)"

if [ -z "$MYSQLD_BIN" ] || [ -z "$MYSQL_BIN" ]; then
  echo "BLOCKED: mysqld/mysql client not found on PATH" >&2
  exit 2
fi

# Refuse to reuse a non-empty datadir (protects any pre-existing instance).
if [ -d "$DATA_DIR" ] && [ -n "$(ls -A "$DATA_DIR" 2>/dev/null)" ]; then
  echo "BLOCKED: datadir $DATA_DIR already exists and is non-empty; refusing to reuse." >&2
  echo "Choose a fresh MYSQL_CONC_HOME." >&2
  exit 2
fi

mkdir -p "$DATA_DIR"
"$MYSQLD_BIN" --initialize-insecure --datadir="$DATA_DIR" --user="$(whoami)"
"$MYSQLD_BIN" --datadir="$DATA_DIR" --socket="$SOCKET" --pid-file="$PID_FILE" \
  --port="$PORT" --bind-address=127.0.0.1 --user="$(whoami)" \
  --mysqlx=0 \
  >"$LOG_FILE" 2>&1 &
echo $! > "$HARNESS_HOME/mysqld-launcher.pid"

for i in $(seq 1 30); do
  if "$MYSQLADMIN_BIN" --socket="$SOCKET" -u root ping >/dev/null 2>&1; then
    break
  fi
  sleep 1
done
"$MYSQLADMIN_BIN" --socket="$SOCKET" -u root ping

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
"$MYSQL_BIN" --socket="$SOCKET" -u root < "$SCRIPT_DIR/schema.sql"

echo "HARNESS_READY url=mysql://root@127.0.0.1:${PORT}/conc_harness socket=$SOCKET datadir=$DATA_DIR"
