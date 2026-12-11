# Intranet endpoint only. connection_string is the RDS intranet address because no public
# connection has been requested for this instance.
output "private_host" {
  description = "Private (intranet) connection address of the instance."
  value       = alicloud_db_instance.this.connection_string
}

output "private_port" {
  description = "Port of the private endpoint (5432 for PostgreSQL)."
  value       = alicloud_db_instance.this.port
}

output "instance_id" {
  description = "RDS instance id."
  value       = alicloud_db_instance.this.id
}

output "database_name" {
  description = "Application database name."
  value       = alicloud_db_database.app.data_base_name
}

output "account_names" {
  description = "Database accounts created by the module."
  value       = [for name in local.account_names : name]
}

output "credential_secret_names" {
  description = "KMS secret name per database account. Read the secret value from KMS, never from this output."
  value       = { for name, secret in alicloud_kms_secret.account : name => secret.secret_name }
}

output "whitelist_cidrs" {
  description = "IP whitelist applied to the instance (application subnet and bastion range)."
  value       = alicloud_db_instance.this.security_ips
}

output "ha_zones" {
  description = "Primary and standby zone of the high-availability pair."
  value       = [var.zone_ids[0], var.zone_ids[1]]
}

output "ssl_status" {
  description = "SSL status reported by RDS after the SSL channel is opened."
  value       = alicloud_db_instance.this.ssl_status
}

output "backup_retention_days" {
  description = "Backup retention passed through to the backup ticket."
  value       = var.backup_retention_days
}
