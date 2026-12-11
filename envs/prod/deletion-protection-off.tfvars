# Negative fixture, kept in the repository on purpose.
#
# It is the prod variable set with deletion_protection = false. Terraform must refuse it:
#
#   terraform plan -var-file deletion-protection-off.tfvars
#   Error: Invalid value for variable
#     on ../../modules/postgres/variables.tf line 82, in variable "deletion_protection":
#   environment=prod requires deletion_protection=true ...
#
# Check A17 in scripts/verify.mjs runs exactly that command and asserts the failure.
# Note: terraform validate does not evaluate this variable, so the error appears at plan time.
name_prefix         = "appspace-prod"
deletion_protection = false
