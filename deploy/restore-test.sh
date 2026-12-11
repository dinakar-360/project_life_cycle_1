#!/bin/sh
# Weekly restore test (backup container, Sundays 2 AM; by hand: docker compose exec backup sh /restore-test.sh).
# Restores the newest dump into a throwaway database, counts rows in the main tables, writes
# /backups/restore-test.json for the System page, then drops the throwaway database.
DB=cycle360_restore_test
OUT=/backups/restore-test.json
now() { date -u +%Y-%m-%dT%H:%M:%SZ; }
fail() {
  printf '{"ok":false,"at":"%s","error":"%s"}\n' "$(now)" "$1" > "$OUT"
  dropdb -h db -U cycle360 --if-exists "$DB" 2>/dev/null
  echo "restore test FAILED: $1"
  exit 1
}

DUMP=$(ls -t /backups/cycle360-*.dump 2>/dev/null | head -n 1)
[ -n "$DUMP" ] || fail "no backup file found"
START=$(date +%s)
dropdb -h db -U cycle360 --if-exists "$DB" || fail "could not clear the old test database"
createdb -h db -U cycle360 "$DB" || fail "could not create the test database"
pg_restore -h db -U cycle360 -d "$DB" --no-owner "$DUMP" > /tmp/restore.log 2>&1 || fail "pg_restore reported errors in $(basename "$DUMP")"
ROWS=$(psql -h db -U cycle360 -d "$DB" -At -c 'SELECT (SELECT count(*) FROM users) + (SELECT count(*) FROM jobs) + (SELECT count(*) FROM versions) + (SELECT count(*) FROM files) + (SELECT count(*) FROM reviews) + (SELECT count(*) FROM reports)') || fail "tables missing after restore"
[ "${ROWS:-0}" -gt 0 ] || fail "restored database is empty"
SECS=$(( $(date +%s) - START ))
dropdb -h db -U cycle360 "$DB"
printf '{"ok":true,"at":"%s","seconds":%s,"rows":%s,"dump":"%s"}\n' "$(now)" "$SECS" "$ROWS" "$(basename "$DUMP")" > "$OUT"
echo "restore test OK: $ROWS rows in ${SECS}s from $(basename "$DUMP")"
