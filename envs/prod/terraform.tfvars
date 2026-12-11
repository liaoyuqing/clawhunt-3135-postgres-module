# Example values for the prod environment. All names, ids and CIDRs are fictional.
region      = "cn-shanghai"
name_prefix = "appspace-prod"

instance_class = "pg.n4.4c.2m"
storage_gb     = 200

zone_ids = ["cn-shanghai-e", "cn-shanghai-f"]

data_vswitch_id = "vsw-proddata01"

app_subnet_cidr = "10.30.10.0/24"
bastion_cidr    = "10.30.250.0/24"

# Production must keep deletion protection on; the module validation rejects false here.
deletion_protection   = true
backup_retention_days = 90
max_connections       = 1000

tags = {
  Owner  = "platform-team"
  Ticket = "S2-INFRA-004"
}
