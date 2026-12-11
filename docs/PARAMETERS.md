# PostgreSQL parameter template

The module writes the parameter template through the `parameters` block of `alicloud_db_instance`,
so every change is visible in `terraform plan` before it is applied.

| Parameter | Value | Why | Change policy |
| --- | --- | --- | --- |
| `max_connections` | `var.max_connections` (dev 500, prod 1000) | Connection headroom for FastAPI workers plus Alembic migrations | Plan review, then apply in the low-peak window; record in CHANGELOG.md |
| `log_min_duration_statement` | `1000` | Log queries slower than one second so slow endpoints are traceable | Plan review; record in CHANGELOG.md |
| `timezone` | `Asia/Shanghai` | Every stored timestamp and every `now()` is in local time, matching the reporting layer | Plan review; record in CHANGELOG.md |
| `rds.force_ssl` | `1` | Reject plaintext connections at the PostgreSQL level, not only at the proxy | Plan review; record in CHANGELOG.md |

`ssl_action = Open` on the instance opens the SSL channel; `rds.force_ssl = 1` is what makes
PostgreSQL actually require TLS for non-loopback connections. Keep both.

## Adding a parameter

1. Add the name and value to `local.parameters` in `modules/postgres/main.tf`.
2. Run `node scripts/verify.mjs` and read `evidence/plan.txt` to confirm the parameter appears.
3. Record the change in `CHANGELOG.md` (parameter, old value, new value, reason, ticket).
4. Change the specification first in staging, then in production inside the low-peak window.
