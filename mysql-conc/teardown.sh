#!/usr/bin/env bash
# Phase 3G — stop the isolated harness mysqld.
# Deliberately does NOT delete the datadir (documented in the Phase 3G
# report); remove $MYSQL_CONC_HOME manually if disk cleanup is desired.
set -euo pipefail

HARNESS_HOME="${MYSQL_CONC_HOME:-/private/var/folders/57/151mnn4x4gj0bf1fbk8657gw0000gn/T/opencode/mysql-conc}"
SOCKET="$HARNESS_HOME/mysql.sock"
MYSQLADMIN_BIN="$(command -v mysqladmin)"

"$MYSQLADMIN_BIN" --socket="$SOCKET" -u root shutdown || true
echo "HARNESS_STOPPED datadir retained at $HARNESS_HOME/data"
