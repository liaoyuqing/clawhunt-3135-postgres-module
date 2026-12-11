# Managed PostgreSQL 16 instance: private-only, dual-AZ high availability, pgvector ready.
#
# Design notes that the plan-semantics assertions rely on:
#   * The instance is attached to exactly one vSwitch (the data subnet) and never receives a
#     public connection string: the module never sets a public connection-string prefix and creates no
#     public-endpoint resource, so the only endpoint that can ever be allocated is the intranet one.
#   * The IP whitelist is built from exactly two inputs: the application subnet and the bastion range.
#   * Account passwords come from random_password and are written to KMS secrets; no module output
#     ever carries a password.

locals {
  instance_name = "${var.name_prefix}-pg16"

  common_tags = merge(
    {
      Module      = "postgres"
      Environment = var.environment
      ManagedBy   = "terraform"
    },
    var.tags,
  )

  account_names = ["app_ro", "app_rw", "db_admin", "monitor"]

  accounts = {
    db_admin = {
      account_type        = "Super"
      db_privilege        = null
      purpose             = "DBA: owns extensions, roles and schema DDL"
      account_description = "privileged DBA account (extension and role owner)"
    }
    app_rw = {
      account_type        = "Normal"
      db_privilege        = "ReadWrite"
      purpose             = "application runtime account (FastAPI/SQLAlchemy read-write)"
      account_description = "application read-write account"
    }
    app_ro = {
      account_type        = "Normal"
      db_privilege        = "ReadOnly"
      purpose             = "analytics and BI read-only account"
      account_description = "read-only reporting account"
    }
    monitor = {
      account_type        = "Normal"
      db_privilege        = null
      purpose             = "monitoring account, granted the pg_monitor role"
      account_description = "monitoring account (pg_monitor role)"
    }
  }

  # The whitelist is deliberately an explicit two-element list. It contains no other entry,
  # no 0.0.0.0/0 and no default VPC range.
  whitelist_cidrs = [var.app_subnet_cidr, var.bastion_cidr]

  # PostgreSQL parameters written through the instance parameter block (UTC is never used:
  # the platform stores every timestamp as Asia/Shanghai local time).
  parameters = {
    max_connections            = tostring(var.max_connections)
    log_min_duration_statement = "1000"
    timezone                   = "Asia/Shanghai"
    "rds.force_ssl"            = "1"
  }
}

resource "alicloud_db_instance" "this" {
  engine                   = "PostgreSQL"
  engine_version           = var.engine_version
  instance_type            = var.instance_class
  instance_storage         = var.storage_gb
  db_instance_storage_type = var.storage_type
  instance_charge_type     = var.instance_charge_type
  instance_name            = local.instance_name

  # HighAvailability with the standby replica placed in the second zone.
  category        = "HighAvailability"
  zone_id         = var.zone_ids[0]
  zone_id_slave_a = var.zone_ids[1]

  # Data subnet only. No public connection string is requested anywhere in this module.
  vswitch_id = var.vswitch_id

  # Private endpoint whitelist: application subnet plus bastion range, nothing else.
  security_ips = local.whitelist_cidrs

  # Enhanced whitelist in VPC mode: only VPC addresses (the two CIDRs above) can be whitelisted,
  # so no classic-network or public entry can be added to this instance by another ticket.
  whitelist_network_type = "VPC"

  # SSL/TLS channel is opened here; rds.force_ssl=1 above makes PostgreSQL refuse plaintext.
  ssl_action = "Open"

  deletion_protection = var.deletion_protection

  dynamic "parameters" {
    for_each = local.parameters
    content {
      name  = parameters.key
      value = parameters.value
    }
  }

  tags = local.common_tags

  lifecycle {
    precondition {
      condition     = var.environment != "prod" || var.deletion_protection
      error_message = "environment=prod requires deletion_protection=true (lifecycle guard on the instance)."
    }

    precondition {
      condition     = length(local.whitelist_cidrs) == 2 && !contains(local.whitelist_cidrs, "0.0.0.0/0")
      error_message = "The whitelist must contain exactly the application subnet and the bastion range; 0.0.0.0/0 is never allowed."
    }
  }
}

resource "alicloud_db_database" "app" {
  instance_id    = alicloud_db_instance.this.id
  data_base_name = var.db_name
  character_set  = "UTF8"
  description    = "Application database for ${local.instance_name}"
}

# One random password per account. special=false keeps the value usable in DSNs, psql variables
# and CI secrets without percent-encoding surprises.
resource "random_password" "account" {
  for_each = toset(local.account_names)

  length      = 32
  special     = false
  min_lower   = 2
  min_upper   = 2
  min_numeric = 2
}

resource "alicloud_db_account" "this" {
  for_each = local.accounts

  db_instance_id      = alicloud_db_instance.this.id
  account_name        = each.key
  account_password    = random_password.account[each.key].result
  account_type        = each.value.account_type
  account_description = each.value.account_description
}

resource "alicloud_db_account_privilege" "app" {
  for_each = { for name, cfg in local.accounts : name => cfg if cfg.db_privilege != null }

  instance_id  = alicloud_db_instance.this.id
  account_name = alicloud_db_account.this[each.key].account_name
  db_names     = [alicloud_db_database.app.data_base_name]
  privilege    = each.value.db_privilege
}

# Passwords are stored in KMS secrets. The secret name is the stable reference that other
# tickets (backup, alerting, deployment) consume through terraform output.
resource "alicloud_kms_secret" "account" {
  for_each = toset(local.account_names)

  secret_name      = "${var.name_prefix}-pg16-${each.value}"
  secret_data      = random_password.account[each.value].result
  secret_data_type = "text"
  version_id       = "v1"
  description      = "PostgreSQL ${each.value} password for ${local.instance_name}"

  force_delete_without_recovery = var.environment != "prod"
  tags                          = local.common_tags
}
