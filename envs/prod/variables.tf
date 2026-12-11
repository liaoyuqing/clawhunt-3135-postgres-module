variable "region" {
  description = "Alibaba Cloud region."
  type        = string
  default     = "cn-shanghai"
}

variable "name_prefix" {
  description = "Prefix for every resource name in this environment."
  type        = string
  default     = "appspace-prod"
}

variable "instance_class" {
  description = "RDS PostgreSQL instance type."
  type        = string
  default     = "pg.n4.4c.2m"
}

variable "storage_gb" {
  description = "Instance storage in GiB."
  type        = number
  default     = 200
}

variable "zone_ids" {
  description = "Two zone ids in the same region: primary and standby."
  type        = list(string)
  default     = ["cn-shanghai-e", "cn-shanghai-f"]
}

variable "data_vswitch_id" {
  description = "vSwitch id of the data subnet that hosts the instance."
  type        = string
  default     = "vsw-proddata01"
}

variable "app_subnet_cidr" {
  description = "Application subnet allowed to reach PostgreSQL."
  type        = string
  default     = "10.30.10.0/24"
}

variable "bastion_cidr" {
  description = "Bastion host range allowed to reach PostgreSQL."
  type        = string
  default     = "10.30.250.0/24"
}

variable "deletion_protection" {
  description = "Instance deletion protection. Must be true in prod."
  type        = bool
  default     = true

  # Environment-level guard, independent of the module one. Terraform reads the tfvars file when a
  # plan or apply starts, so setting deletion_protection = false in any -var-file of this directory
  # is rejected here as well.
  validation {
    condition     = var.deletion_protection
    error_message = "environment=prod requires deletion_protection=true: envs/prod refuses deletion_protection=false."
  }
}

variable "backup_retention_days" {
  description = "Backup retention in days, passed through to the backup ticket."
  type        = number
  default     = 90
}

variable "max_connections" {
  description = "PostgreSQL max_connections value."
  type        = number
  default     = 1000
}

variable "tags" {
  description = "Extra tags applied to every resource."
  type        = map(string)
  default     = {}
}
