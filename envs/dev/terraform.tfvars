# Example values for the dev environment. All names, ids and CIDRs are fictional.
region      = "cn-shanghai"
name_prefix = "appspace-dev"

instance_class = "pg.n2.2c.2m"
storage_gb     = 50

zone_ids = ["cn-shanghai-e", "cn-shanghai-f"]

# Data subnet only. The instance never gets a public connection string.
data_vswitch_id = "vsw-devdata01"

# Whitelist: application subnet plus bastion range, nothing else.
app_subnet_cidr = "10.20.10.0/24"
bastion_cidr    = "10.20.250.0/24"

deletion_protection   = true
backup_retention_days = 14
max_connections       = 500

tags = {
  Owner  = "platform-team"
  Ticket = "S2-INFRA-004"
}
