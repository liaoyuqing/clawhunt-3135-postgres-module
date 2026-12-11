# Change and rollback policy

## Specification change (instance class, storage, engine patch)

1. Create the change on a branch and open a plan in review; the plan must show a change to the
   instance and nothing else (`Plan: 0 to add, 1 to change, 0 to destroy` is the expected shape).
2. Apply in the low-peak window defined for the environment, with the DBA on call.
3. Storage is raised, never lowered; a downgrade needs a new instance and a data migration ticket.

## Parameter change

1. Change `local.parameters` (or the variable that feeds it).
2. Run `node scripts/verify.mjs`, then read the parameter block in `evidence/plan.txt`.
3. Append a line to `CHANGELOG.md` with parameter, old value, new value, reason and ticket.
4. Apply in staging first; production only in the low-peak window.

## Rolling back

- Rollback is a normal pull request: revert the commit that changed the parameter or the class and
  apply the resulting plan. The module keeps no hidden state, so the revert plan is auditable.
- A reverted parameter change is applied like any other change and is recorded in `CHANGELOG.md`
  with the value that was restored.

## Deleting an instance

- `deletion_protection` is true by default and must stay true in prod (variable validation plus
  `lifecycle.precondition`). To remove a non-production instance, set it to false in dev or
  staging, apply, then destroy in a separate reviewed change.
- KMS secrets created by the module use `force_delete_without_recovery=false` in prod, so a
  deleted secret keeps its recovery window; do not shorten it in production.
- A production instance is never destroyed from the pipeline. It is decommissioned by a ticket that
  names the backup, the retention window and the account owner.
