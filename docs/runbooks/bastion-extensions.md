# Runbook: install extensions and grant pg_monitor from the bastion host

`CREATE EXTENSION` needs the privileged account (`db_admin`), which is why this is a documented
operator step and not a Terraform resource. Run it once per instance, right after the first apply.

## 0. Prerequisites

- The instance exists and the database accounts were created by the module apply.
- You are on the bastion host, which is inside `var.bastion_cidr` and therefore on the whitelist.
- Read the endpoint from Terraform, never from a chat message:

```bash
terraform -chdir=envs/dev output -raw private_host
terraform -chdir=envs/dev output -raw private_port
terraform -chdir=envs/dev output -json credential_secret_names
```

## 1. Fetch the db_admin password from KMS

```bash
export PGHOST="$(terraform -chdir=envs/dev output -raw private_host)"
export PGPORT="$(terraform -chdir=envs/dev output -raw private_port)"
export PGUSER=db_admin
export PGDATABASE=app_db
export PGSSLMODE=require
export PGPASSWORD="$(aliyun kms GetSecretValue \
  --SecretName "$(terraform -chdir=envs/dev output -json credential_secret_names | jq -r .db_admin)" \
  --query SecretData --output text)"
```

Nothing is written to disk: the password lives in the environment for the length of the session.

## 2. Install the extensions

```bash
psql -v ON_ERROR_STOP=1 -f sql/01_extensions.sql | tee evidence/logs/psql-ac2.log
```

Expected tail of the output: a table with `pgcrypto`, `pg_trgm`, `vector` and their versions.

## 3. Verification query (acceptance criterion 2)

```bash
psql -v ON_ERROR_STOP=1 -f sql/99_verify.sql | tee -a evidence/logs/psql-ac2.log
```

The `SELECT extname FROM pg_extension` block must list `vector`; `99_verify.sql` raises an
exception if any of the three extensions is missing, so a zero exit code is the pass condition.

Take a screenshot of the terminal showing the psql prompt, the command and the `vector` row, and
store it as `evidence/pg16-extensions.png` (at least 1400 px wide).

## 4. Grant the monitoring role

```bash
psql -v ON_ERROR_STOP=1 -f sql/02_monitor_role.sql
```

The output lists `monitor` as a member of `pg_monitor`. The account itself is created by Terraform;
only the role grant is SQL, because RDS for PostgreSQL does not accept role grants through the API.

## 5. When something fails

| Symptom | Cause | Fix |
| --- | --- | --- |
| `could not connect ... Connection refused` | Bastion range not in the whitelist | Check `terraform output whitelist_cidrs`; fix the variable, never add `0.0.0.0/0` |
| `permission denied to create extension` | Connected as `app_rw` or `app_ro` | Reconnect as `db_admin` |
| `extension "vector" is not available` | The instance does not ship pgvector | Open a support ticket for the instance edition, do not work around it |
| `SSL is required` | Client started with `PGSSLMODE=disable` | Use `PGSSLMODE=require` |
