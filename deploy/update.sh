#!/bin/sh
# Updates Cycle 360 on the server PC to the newest version on GitHub.
#   sh deploy/update.sh            → the real studio copy
#   sh deploy/update.sh --staging  → the test copy (do this first)
# On the Synology NAS run it with sudo (docker needs it there).
# Steps: database backup → keep the running image as "previous" → pull → build → start → health check.
# If the new version does not become healthy in 3 minutes, the previous image is started again.
set -eu
cd "$(dirname "$0")/.."

if [ "${1:-}" = "--staging" ]; then
  PROJECT=cycle360-test; ENVFILE=.env.staging
  COMPOSE="docker compose -p $PROJECT --env-file .env.staging -f docker-compose.yml -f deploy/staging.yml --profile full"
else
  PROJECT=cycle360; ENVFILE=.env
  COMPOSE="docker compose -p $PROJECT --profile full"
fi
# Same backups folder the nightly dumps use (BACKUP_PATH in the env file), else ./backups.
BACKUPS=$(sed -n 's/^BACKUP_PATH=//p' "$ENVFILE" | tail -n 1)
BACKUPS=${BACKUPS:-backups}
IMAGE="$PROJECT-app"
STAMP=$(date +%F-%H%M)

echo "1/5  Backing up the database to $BACKUPS/pre-update-$STAMP.dump"
$COMPOSE exec -T db pg_dump -U cycle360 -Fc cycle360 > "$BACKUPS/pre-update-$STAMP.dump"
[ -s "$BACKUPS/pre-update-$STAMP.dump" ] || { echo "Backup is empty. Stopping; nothing was changed."; exit 1; }

echo "2/5  Keeping the running version as $IMAGE:previous"
docker image tag "$IMAGE:latest" "$IMAGE:previous" 2>/dev/null || echo "     (no running image yet)"
OLD_COMMIT=$(git rev-parse --short HEAD)

echo "3/5  Getting the new version"
git pull --ff-only
NEW_COMMIT=$(git rev-parse --short HEAD)
[ "$OLD_COMMIT" != "$NEW_COMMIT" ] || echo "     Already up to date ($NEW_COMMIT); rebuilding anyway."

echo "4/5  Building and starting"
$COMPOSE up -d --build

echo "5/5  Waiting for the app to report healthy"
CID=$($COMPOSE ps -q app)
i=0
while [ $i -lt 36 ]; do
  STATUS=$(docker inspect -f '{{.State.Health.Status}}' "$CID" 2>/dev/null || echo starting)
  if [ "$STATUS" = "healthy" ]; then
    echo "Done: $OLD_COMMIT → $NEW_COMMIT is running and healthy."
    exit 0
  fi
  i=$((i + 1)); sleep 5
done

echo "The new version did not become healthy. Going back to the previous version."
$COMPOSE logs --tail 40 app || true
if docker image inspect "$IMAGE:previous" > /dev/null 2>&1; then
  docker image tag "$IMAGE:previous" "$IMAGE:latest"
  git checkout -q "$OLD_COMMIT"
  $COMPOSE up -d --no-build
  echo "Previous version ($OLD_COMMIT) started again. The code folder is now detached at $OLD_COMMIT;"
  echo "run 'git checkout main' once the problem is fixed."
fi
echo
echo "If the new version changed the database before failing, restore the backup taken in step 1:"
echo "  $COMPOSE exec -T db pg_restore -U cycle360 -d cycle360 --clean --if-exists < $BACKUPS/pre-update-$STAMP.dump"
exit 1
