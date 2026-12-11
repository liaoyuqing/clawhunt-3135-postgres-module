terraform {
  required_version = ">= 1.9.0"

  required_providers {
    alicloud = {
      source  = "aliyun/alicloud"
      version = "1.291.0"
    }
    random = {
      source  = "hashicorp/random"
      version = "3.9.1"
    }
  }
}

# Credentials come from the environment only (ALICLOUD_ACCESS_KEY / ALICLOUD_SECRET_KEY, or an
# instance role). Nothing is hard-coded in this repository.
provider "alicloud" {
  region = var.region
}

module "postgres" {
  source = "../../modules/postgres"

  name_prefix = var.name_prefix
  environment = "prod"

  instance_class        = var.instance_class
  storage_gb            = var.storage_gb
  zone_ids              = var.zone_ids
  vswitch_id            = var.data_vswitch_id
  deletion_protection   = var.deletion_protection
  backup_retention_days = var.backup_retention_days
  max_connections       = var.max_connections

  app_subnet_cidr = var.app_subnet_cidr
  bastion_cidr    = var.bastion_cidr

  tags = var.tags
}
