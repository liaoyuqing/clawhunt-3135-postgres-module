# What the plan must prove

The delivery has no cloud credentials, so the acceptance criteria are proven with a real
`terraform plan` (the provider builds the plan offline) plus deterministic assertions over the
plan JSON. `scripts/verify.mjs` runs all of it and writes the evidence below.

| Check | Assertion | Evidence |
| --- | --- | --- |
| A01 | No resource whose type contains `public`, `db_connection` or `db_proxy` is planned | `evidence/plan.json` |
| A02 | Exactly one `alicloud_db_instance`, engine `PostgreSQL` 16.0, action `create` | `evidence/plan.txt` |
| A03 | `category=HighAvailability`, `zone_id` and `zone_id_slave_a` are the two `zone_ids` | `evidence/plan.txt` |
| A04 | `vswitch_id` equals the data subnet vSwitch | `evidence/plan.txt` |
| A05 | `security_ips` deep-equals `[app_subnet_cidr, bastion_cidr]` | `evidence/plan.txt` |
| A06 | `0.0.0.0/0` appears nowhere in the plan | `evidence/plan.json` |
| A07 | The public connection prefix is provider-computed and unknown, never set by configuration | `evidence/plan.json` |
| A18 | `whitelist_network_type=VPC`: enhanced whitelist, only VPC addresses can be listed | `evidence/plan.txt` |
| A19 | Configuration declares only the six expected resource blocks, none public | `evidence/plan.json` |
| A20 | Instance configuration sets no connection-string or public attribute; whitelist/SSL/zones all come from code | `evidence/plan.json` |
| A21 | The whitelist expression references only `var.app_subnet_cidr` and `var.bastion_cidr` | `evidence/plan.json` |
| A08 | Parameters: `max_connections`, `log_min_duration_statement=1000`, `timezone=Asia/Shanghai`, `rds.force_ssl=1` | `evidence/plan.txt` |
| A09 | `ssl_action=Open` | `evidence/plan.txt` |
| A10 | `deletion_protection=true` in dev | `evidence/plan.txt` |
| A11 | Four accounts, `account_password` unknown until apply | `evidence/plan.json` |
| A12 | Four KMS secrets named `<prefix>-pg16-<account>`, `secret_data` unknown until apply | `evidence/plan.json` |
| A13 | `app_db` created with `UTF8` | `evidence/plan.json` |
| A14 | `app_rw=ReadWrite`, `app_ro=ReadOnly` on `app_db` | `evidence/plan.json` |
| A15 | Eight outputs, none sensitive, no password-shaped value | `evidence/plan.json` |
| A16 | `Plan: 16 to add, 0 to change, 0 to destroy.` | `evidence/plan.txt` |
| A17 | prod with `deletion_protection=false` fails with `Invalid value for variable` | `evidence/logs/09-prod-validation-negative.log` |

## Why the plan is trustworthy without credentials

`provider alicloud` is configured from `ALICLOUD_ACCESS_KEY` / `ALICLOUD_SECRET_KEY`. For a plan the
provider only needs credentials to be present, not valid: it computes the diff locally and marks
every server-side attribute as unknown. A plan built with dummy keys is the same plan a real apply
would start from, which is exactly what AC1 and AC3 need.

## Why AC4 is a plan-time error

`terraform validate` never reads `*.tfvars`, so any validation that depends on a provided value is
evaluated when Terraform reads the variables, that is when a plan is built (Terraform documentation:
custom validation rules "are evaluated during `terraform plan` and `terraform apply`"). The negative
fixture `envs/prod/deletion-protection-off.tfvars` therefore fails
`terraform plan -var-file deletion-protection-off.tfvars` with `Error: Invalid value for variable`,
pointing at the fixture line, and Terraform aborts before anything is created.

The guard exists three times, on purpose:

1. `envs/prod` own `variable "deletion_protection"` validation (single variable, fires on the tfvars value),
2. the module `variable "deletion_protection"` validation (cross-variable against `var.environment`),
3. a `lifecycle.precondition` on the instance (last line of defence during plan).

`node scripts/check-negative.mjs --tf <terraform> --work <scratch-dir>` runs validate and then the rejected plan and prints
`RESULT: REJECTED AS EXPECTED (exit=1)`.
