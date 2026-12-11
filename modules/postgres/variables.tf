variable "name_prefix" {
  description = "Short prefix for the RDS instance name, database and KMS secret names. Lowercase letters, digits and dashes."
  type        = string

  validation {
    condition     = can(regex("^[a-z][a-z0-9-]{2,28}$", var.name_prefix))
    error_message = "name_prefix must match ^[a-z][a-z0-9-]{2,28}$ (lowercase letters, digits and dashes)."
  }
}

variable "environment" {
  description = "Deployment environment. prod turns on the strict guards (deletion protection, longer secret retention)."
  type        = string

  validation {
    condition     = contains(["dev", "staging", "prod"], var.environment)
    error_message = "environment must be one of: dev, staging, prod."
  }
}

variable "instance_class" {
  description = "RDS PostgreSQL instance type (for example pg.n2.2c.2m). Must be a class that is sold in the target region."
  type        = string
}

variable "storage_gb" {
  description = "Instance storage size in GiB."
  type        = number
  default     = 50

  validation {
    condition     = var.storage_gb >= 20 && var.storage_gb <= 64000 && floor(var.storage_gb) == var.storage_gb
    error_message = "storage_gb must be a whole number between 20 and 64000."
  }
}

variable "zone_ids" {
  description = "Exactly two zone ids in the same region: [primary, standby]. The instance is created as HighAvailability with the standby in the second zone."
  type        = list(string)

  validation {
    condition     = length(var.zone_ids) == 2 && length(distinct(var.zone_ids)) == 2
    error_message = "zone_ids must contain exactly two distinct zone ids (primary and standby) in the same region."
  }
}

variable "vswitch_id" {
  description = "Data-subnet vSwitch id. The instance is attached to this vSwitch only; it is never placed in a public subnet."
  type        = string

  validation {
    condition     = can(regex("^vsw-[a-z0-9]+$", var.vswitch_id))
    error_message = "vswitch_id must be a vSwitch id such as vsw-abc123."
  }
}

variable "app_subnet_cidr" {
  description = "CIDR of the application subnet that is allowed to reach PostgreSQL."
  type        = string

  validation {
    condition     = can(cidrhost(var.app_subnet_cidr, 0)) && tonumber(split("/", var.app_subnet_cidr)[1]) >= 8 && var.app_subnet_cidr != "0.0.0.0/0"
    error_message = "app_subnet_cidr must be a real CIDR block with a prefix length of 8 or more, and it must not be 0.0.0.0/0."
  }
}

variable "bastion_cidr" {
  description = "CIDR of the bastion host range that is allowed to reach PostgreSQL for break-glass operations."
  type        = string

  validation {
    condition     = can(cidrhost(var.bastion_cidr, 0)) && tonumber(split("/", var.bastion_cidr)[1]) >= 8 && var.bastion_cidr != "0.0.0.0/0"
    error_message = "bastion_cidr must be a real CIDR block with a prefix length of 8 or more, and it must not be 0.0.0.0/0."
  }
}

variable "deletion_protection" {
  description = "Instance deletion protection. It is allowed to be false in dev and staging, but must be true when environment is prod."
  type        = bool
  default     = true

  validation {
    condition     = !(var.environment == "prod" && var.deletion_protection == false)
    error_message = "environment=prod requires deletion_protection=true: a production PostgreSQL instance must never be deletable by accident."
  }
}

variable "backup_retention_days" {
  description = "Backup retention in days. The backup policy resource is managed by the backup ticket, so the module only validates and passes this value through."
  type        = number
  default     = 30

  validation {
    condition     = var.backup_retention_days >= 7 && var.backup_retention_days <= 730 && floor(var.backup_retention_days) == var.backup_retention_days
    error_message = "backup_retention_days must be a whole number between 7 and 730."
  }
}

variable "max_connections" {
  description = "PostgreSQL max_connections parameter value (written through the instance parameter block)."
  type        = number
  default     = 500

  validation {
    condition     = var.max_connections >= 50 && var.max_connections <= 8000 && floor(var.max_connections) == var.max_connections
    error_message = "max_connections must be a whole number between 50 and 8000; larger values exceed the instance memory budget."
  }
}

variable "db_name" {
  description = "Name of the application database created inside the instance."
  type        = string
  default     = "app_db"

  validation {
    condition     = can(regex("^[a-z][a-z0-9_]{2,62}$", var.db_name))
    error_message = "db_name must match ^[a-z][a-z0-9_]{2,62}$."
  }
}

variable "engine_version" {
  description = "RDS PostgreSQL engine version. This module is built and tested against PostgreSQL 16."
  type        = string
  default     = "16.0"
}

variable "instance_charge_type" {
  description = "Charge type of the instance (Postpaid or Prepaid)."
  type        = string
  default     = "Postpaid"

  validation {
    condition     = contains(["Postpaid", "Prepaid"], var.instance_charge_type)
    error_message = "instance_charge_type must be Postpaid or Prepaid."
  }
}

variable "storage_type" {
  description = "Storage type of the instance. cloud_essd is the default for PostgreSQL 16."
  type        = string
  default     = "cloud_essd"

  validation {
    condition     = contains(["cloud_essd", "cloud_ssd", "local_ssd"], var.storage_type)
    error_message = "storage_type must be one of: cloud_essd, cloud_ssd, local_ssd."
  }
}

variable "tags" {
  description = "Extra tags applied to every resource that supports tagging."
  type        = map(string)
  default     = {}
}
