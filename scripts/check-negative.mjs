#!/usr/bin/env node
// One-command reproduction of the prod deletion-protection guard (acceptance criterion 4).
//
//   node scripts/check-negative.mjs [--tf <terraform>] [--work <scratch-root>]
//
// It copies envs/prod and modules/postgres into a scratch directory (so the repository never gets
// a .terraform hat), runs `terraform plan -var-file deletion-protection-off.tfvars` and expects
// Terraform to refuse the run. Exit 0 means "rejected as expected"; exit 1 means the guard is gone.
//
// Why plan and not validate: Terraform evaluates variable validation rules when it reads the
// variables, which happens when a plan is built, because only then are -var-file values known.
// `terraform validate` never reads tfvars, so the negative fixture cannot fail there. The script
// prints the validate result first, then the plan run that must fail.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const argv = process.argv.slice(2);
const tfIndex = argv.indexOf("--tf");
const terraform = tfIndex >= 0 ? argv[tfIndex + 1] : (process.env.TERRAFORM_BIN || "terraform");
const fixture = "deletion-protection-off.tfvars";

// --work lets CI keep the scratch copy on a disk with room for the provider (300 MB+).
const workIndex = argv.indexOf("--work");
const scratchRoot = workIndex >= 0 ? path.resolve(argv[workIndex + 1]) : os.tmpdir();
fs.mkdirSync(scratchRoot, { recursive: true });
const scratch = fs.mkdtempSync(path.join(scratchRoot, "pg3135-negative-"));
for (const part of ["modules", "envs"]) {
  fs.cpSync(path.join(repoRoot, part), path.join(scratch, part), { recursive: true });
}
const prodDir = path.join(scratch, "envs", "prod");

if (!fs.existsSync(path.join(prodDir, fixture))) {
  console.error("missing fixture " + fixture);
  process.exit(1);
}

const run = (args) => spawnSync(terraform, args, {
  cwd: prodDir,
  encoding: "utf8",
  env: { ...process.env, TF_IN_AUTOMATION: "1" },
  maxBuffer: 64 * 1024 * 1024,
});

const init = run(["init", "-backend=false", "-input=false", "-no-color"]);
if (init.status !== 0) {
  console.error("terraform init failed, provider plugins are required:");
  console.error((init.stderr || "").trim().split("\n").slice(-8).join("\n"));
  process.exit(1);
}

const validate = run(["validate", "-no-color"]);
console.log(`terraform validate exit=${validate.status} (Terraform does not read tfvars here)`);

const plan = run(["plan", "-input=false", "-no-color", "-var-file", fixture]);
const output = (plan.stderr || "") + (plan.stdout || "");
const lines = output.trim().split("\n");
const checks = [
  ["plan exit code is non-zero", plan.status !== 0],
  ["error type is Invalid value for variable", output.includes("Invalid value for variable")],
  ["message names the prod deletion-protection rule", output.includes("environment=prod requires deletion_protection=true")],
];
for (const [label, ok] of checks) console.log(`${ok ? "PASS" : "FAIL"}  ${label}`);
const errorAt = lines.findIndex((line) => line.startsWith("Error:"));
console.log("--- error Terraform raised ---");
console.log(lines.slice(errorAt, errorAt + 12).join("\n"));
const rejected = checks.every(([, ok]) => ok);
console.log(rejected
  ? `RESULT: REJECTED AS EXPECTED (plan exit=${plan.status})`
  : "RESULT: GUARD MISSING (the fixture was accepted)");

// Windows keeps the provider executable open for a moment after the last run, so a single rmSync can
// throw ENOTEMPTY/EBUSY. Cleanup must never change the verdict of the check: retry a few times and,
// if the directory still cannot be removed, say so and leave it for the caller.
try {
  fs.rmSync(scratch, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
} catch (error) {
  console.log(`note: scratch directory kept at ${scratch} (${error.code || error.message})`);
}
process.exit(rejected ? 0 : 1);
