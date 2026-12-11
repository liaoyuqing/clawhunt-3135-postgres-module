output "private_host" {
  description = "Private endpoint host of the PostgreSQL instance."
  value       = module.postgres.private_host
}

output "private_port" {
  description = "Private endpoint port."
  value       = module.postgres.private_port
}

output "instance_id" {
  description = "RDS instance id."
  value       = module.postgres.instance_id
}

output "database_name" {
  description = "Application database name."
  value       = module.postgres.database_name
}

output "credential_secret_names" {
  description = "KMS secret name per database account."
  value       = module.postgres.credential_secret_names
}

output "whitelist_cidrs" {
  description = "IP whitelist applied to the instance."
  value       = module.postgres.whitelist_cidrs
}

output "ha_zones" {
  description = "Primary and standby zones."
  value       = module.postgres.ha_zones
}

output "backup_retention_days" {
  description = "Backup retention passed through to the backup ticket."
  value       = module.postgres.backup_retention_days
}
