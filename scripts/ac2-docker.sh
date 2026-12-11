#!/usr/bin/env bash
# AC2 acceptance queries against a containerised PostgreSQL 16 + pgvector.
# Prints a transcript (commands, results, exit status of each step) on stdout so
# the run can be captured as evidence. The container is removed afterwards.
#
#   bash scripts/ac2-docker.sh | tee evidence/logs/ac2-docker.log
set -uo pipefail

IMAGE="${AC2_IMAGE:-pgvector/pgvector:pg16}"
NAME="ac2-pg16-$$"
DB=app_db
# Throw-away password for an ephemeral container. Never printed, never stored.
PW="$(head -c 32 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 24)"

cleanup() { docker rm -f "$NAME" >/dev/null 2>&1 || true; }
trap cleanup EXIT

run() {
  echo ""
  echo "\$ $*"
  "$@"
  echo "[exit=$?]"
}

echo "# AC2 evidence - PostgreSQL 16 + pgvector in a container"
echo "# captured(UTC): $(date -u +%Y-%m-%dT%H:%M:%SZ)"
echo "# image: $IMAGE"
# Digests are shortened to 12 hex chars on purpose: full image/commit digests are
# kept out of the repository.
IMG_ID=$(docker image inspect "$IMAGE" --format '{{.Id}}' 2>/dev/null | cut -c1-19)
IMG_DIGEST=$(docker image inspect "$IMAGE" --format '{{index .RepoDigests 0}}' 2>/dev/null | sed 's/^[^@]*@//' | cut -c1-19)
echo "# image id: ${IMG_ID:-unavailable}"
echo "# repo digest: ${IMG_DIGEST:-unavailable} (shortened)"
echo "# note: this is a container, not the customer bastion; the module + scripts/ac2-collect.sh"
echo "#       are the same queries that must be run against the dev instance after apply."

echo ""
echo "\$ docker run -d --name $NAME -e POSTGRES_PASSWORD=*** -e POSTGRES_DB=$DB $IMAGE"
docker run -d --name "$NAME" -e POSTGRES_PASSWORD="$PW" -e POSTGRES_DB="$DB" "$IMAGE" >/dev/null
echo "[exit=$?]"

ready=0
i=0
while [ $i -lt 60 ]; do
  if docker exec "$NAME" pg_isready -U postgres -d "$DB" >/dev/null 2>&1; then ready=1; break; fi
  sleep 1
  i=$((i + 1))
done
echo "# server ready after ${i}s: $ready"

docker cp sql "$NAME":/sql >/dev/null 2>&1

run docker exec "$NAME" psql -U postgres -d "$DB" -X -A -t -c "SELECT version();"
run docker exec "$NAME" psql -U postgres -d "$DB" -X -v ON_ERROR_STOP=1 -f /sql/01_extensions.sql
run docker exec "$NAME" psql -U postgres -d "$DB" -X -c "SELECT extname FROM pg_extension ORDER BY extname;"
run docker exec "$NAME" psql -U postgres -d "$DB" -X -c "SELECT extname, extversion FROM pg_extension ORDER BY extname;"
run docker exec "$NAME" psql -U postgres -d "$DB" -X -v ON_ERROR_STOP=1 -f /sql/99_verify.sql

echo ""
echo "\$ psql -c 'CREATE ROLE monitor'   (the module creates it; here it is created by hand)"
docker exec "$NAME" psql -U postgres -d "$DB" -X -v ON_ERROR_STOP=1 -c "CREATE ROLE monitor"
echo "[exit=$?]"
run docker exec "$NAME" psql -U postgres -d "$DB" -X -v ON_ERROR_STOP=1 -f /sql/02_monitor_role.sql
run docker exec "$NAME" psql -U postgres -d "$DB" -X -A -t -c "SELECT count(*) FROM pg_roles WHERE rolname = 'monitor';"

echo ""
echo "# end of session"
