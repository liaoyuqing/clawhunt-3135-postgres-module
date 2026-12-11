#!/usr/bin/env bash
# Acceptance criterion 2, collector: run this on the bastion host after the instance is up.
#
#   export PGHOST="$(terraform -chdir=envs/dev output -raw private_host)"
#   export PGPORT="$(terraform -chdir=envs/dev output -raw private_port)"
#   export PGDATABASE=app_db PGUSER=db_admin PGSSLMODE=require
#   export PGPASSWORD="$(aliyun kms GetSecretValue --SecretName <secret name> --query SecretData --output text)"
#   bash scripts/ac2-collect.sh | tee evidence/logs/psql-ac2.log
#
# It never prints the password and never writes it to disk.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
: "${PGHOST:?PGHOST must point at the private endpoint}"
: "${PGUSER:?PGUSER must be set}"
: "${PGDATABASE:?PGDATABASE must be set}"
echo "# host: $(hostname)  # date(UTC): $(date -u +%Y-%m-%dT%H:%M:%SZ)"
echo "# target: $PGHOST:$PGPORT db=$PGDATABASE sslmode=${PGSSLMODE:-prefer}"
echo
echo '$ psql --version'
psql --version
echo
echo '$ psql -X -A -t -c "SELECT version();"'
psql -X -A -t -c "SELECT version();"
echo
echo '$ psql -X -v ON_ERROR_STOP=1 -f sql/01_extensions.sql'
psql -X -v ON_ERROR_STOP=1 -f "$here/../sql/01_extensions.sql"
echo
echo '$ psql -X -c "SELECT extname FROM pg_extension ORDER BY extname;"'
psql -X -c "SELECT extname FROM pg_extension ORDER BY extname;"
echo
echo '$ psql -X -v ON_ERROR_STOP=1 -f sql/99_verify.sql'
psql -X -v ON_ERROR_STOP=1 -f "$here/../sql/99_verify.sql"
echo
echo '# expected: pg_trgm, pgcrypto, plpgsql and vector are listed, 99_verify.sql returns DO with no exception'
