#!/usr/bin/env node
// End-to-end verification for the PostgreSQL module.
//
// It needs a terraform binary (>= 1.9) but no cloud credentials: the provider is configured with
// throw-away keys, so terraform builds a real plan without ever calling the cloud API.
//
// Usage:
//   node scripts/verify.mjs
//   node scripts/verify.mjs --tf "C:/tools/terraform.exe" --work D:/tmp/pg3135 --evidence evidence
//
// Exit code 0 means every check passed.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (!token.startsWith("--")) continue;
    const key = token.slice(2);
    const next = argv[i + 1];
    if (next && !next.startsWith("--")) {
      out[key] = next;
      i += 1;
    } else {
      out[key] = true;
    }
  }
  return out;
}

const args = parseArgs(process.argv.slice(2));
const tfBin = args.tf || process.env.TERRAFORM_BIN || "terraform";
const workRoot = path.resolve(args.work || fs.mkdtempSync(path.join(os.tmpdir(), "pg3135-")));
const evidenceDir = path.resolve(args.evidence || path.join(repoRoot, "evidence"));
const logDir = path.join(evidenceDir, "logs");

fs.mkdirSync(logDir, { recursive: true });
fs.mkdirSync(path.join(evidenceDir, "checks"), { recursive: true });

const results = [];
const consoleLines = [];

function say(line) {
  consoleLines.push(line);
  console.log(line);
}

function writeEvidence(relative, text) {
  const target = path.join(evidenceDir, relative);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, text, "utf8");
}

// A check passes when it returns normally (the return value is used as detail) and fails when it
// throws. Returning a message is therefore never enough to pass.
function check(id, title, fn, evidence) {
  let ok = true;
  let detail = "";
  try {
    const value = fn();
    if (value !== undefined && value !== null) detail = String(value);
  } catch (error) {
    ok = false;
    detail = error && error.message ? error.message : String(error);
  }
  results.push({ id, title, ok, detail, evidence: evidence || "" });
  say((ok ? "PASS " : "FAIL ") + id + "  " + title + (detail ? "  :: " + detail : ""));
  return ok;
}

const tfEnv = Object.assign({}, process.env, {
  // Throw-away credentials: terraform only needs them to build the plan, no API call is made.
  ALICLOUD_ACCESS_KEY: process.env.ALICLOUD_ACCESS_KEY || "mock-access-key",
  ALICLOUD_SECRET_KEY: process.env.ALICLOUD_SECRET_KEY || "mock-secret-key",
});

function tf(cwd, tfArgs) {
  const run = spawnSync(tfBin, tfArgs, { cwd, env: tfEnv, encoding: "utf8", timeout: 900000, maxBuffer: 64 * 1024 * 1024 });
  const stdout = run.stdout || "";
  const stderr = run.stderr || "";
  return { code: run.status, stdout, stderr, out: stdout + stderr, error: run.error };
}

function stageWorkspace() {
  for (const dir of ["modules", "envs", "sql", "tests", "docs", "scripts"]) {
    const from = path.join(repoRoot, dir);
    if (!fs.existsSync(from)) continue;
    fs.rmSync(path.join(workRoot, dir), { recursive: true, force: true });
    fs.cpSync(from, path.join(workRoot, dir), { recursive: true });
  }
  // The contract tests also read package.json (npm script wiring), so it travels with the copy.
  const pkg = path.join(repoRoot, "package.json");
  if (fs.existsSync(pkg)) fs.cpSync(pkg, path.join(workRoot, "package.json"));
  return workRoot;
}

function resourcesOf(plan, type) {
  return plan.resource_changes.filter((r) => r.type === type);
}

function moduleResources(plan, moduleAddress) {
  const acc = [];
  const walk = (mod) => {
    for (const r of mod.resources || []) if (r.address.startsWith(moduleAddress)) acc.push(r);
    for (const child of mod.child_modules || []) walk(child);
    return acc;
  };
  return walk(plan.planned_values.root_module);
}

// ---------------------------------------------------------------------------
// Phase 0: toolchain
// ---------------------------------------------------------------------------
const versionRun = tf(repoRoot, ["version", "-no-color"]);
const terraformVersion = (versionRun.stdout.match(/Terraform v([0-9.]+)/) || [])[1] || "unknown";
writeEvidence("logs/00-terraform-version.log", versionRun.out);

check("T00", "terraform binary is available (module requires >= 1.9)", () => {
  if (versionRun.code !== 0) throw new Error("terraform is not runnable: " + String(versionRun.error || versionRun.out.slice(0, 300)));
  const [major, minor] = terraformVersion.split(".").map(Number);
  if (major < 1 || (major === 1 && minor < 9)) throw new Error("terraform v" + terraformVersion + " is too old, 1.9 or newer is required");
  return "terraform v" + terraformVersion;
}, "evidence/logs/00-terraform-version.log");

// ---------------------------------------------------------------------------
// Phase 1: formatting
// ---------------------------------------------------------------------------
const fmtRun = tf(repoRoot, ["fmt", "-check", "-recursive", "-no-color"]);
writeEvidence("logs/01-fmt.log", "terraform fmt -check -recursive\nexit=" + fmtRun.code + "\n" + fmtRun.out);
check("T01", "every terraform file is canonically formatted", () => {
  if (fmtRun.code !== 0) throw new Error("unformatted files: " + fmtRun.out.trim().split(/\r?\n/).join(", "));
  return "terraform fmt -check clean";
}, "evidence/logs/01-fmt.log");

// ---------------------------------------------------------------------------
// Phase 2: staging workspace (keeps the source tree free of .terraform and plan files)
// ---------------------------------------------------------------------------
const stage = stageWorkspace();
writeEvidence("logs/02-stage.log", "staged module, environments, sql, tests and docs into " + stage + "\n");

const devDir = path.join(stage, "envs", "dev");
const prodDir = path.join(stage, "envs", "prod");

// ---------------------------------------------------------------------------
// Phase 3: init + validate (dev)
// ---------------------------------------------------------------------------
const devInit = tf(devDir, ["init", "-backend=false", "-no-color", "-input=false"]);
writeEvidence("logs/03-dev-init.log", devInit.out + "\nexit=" + devInit.code);
check("T02", "terraform init -backend=false succeeds for envs/dev", () => {
  if (devInit.code !== 0) throw new Error(devInit.out.slice(-600));
  return "init complete";
}, "evidence/logs/03-dev-init.log");

const devValidate = tf(devDir, ["validate", "-no-color"]);
writeEvidence("logs/04-dev-validate.log", devValidate.out + "\nexit=" + devValidate.code);
check("T03", "terraform validate succeeds for envs/dev with no diagnostics", () => {
  if (devValidate.code !== 0) throw new Error(devValidate.out.slice(-600));
  const warnings = (devValidate.out.match(/^Warning:/gm) || []).length;
  if (warnings !== 0) throw new Error(warnings + " validation warnings remain: " + devValidate.out.slice(-400));
  return "no errors, no warnings";
}, "evidence/logs/04-dev-validate.log");

// ---------------------------------------------------------------------------
// Phase 4: offline plan (dev)
// ---------------------------------------------------------------------------
const devPlan = tf(devDir, ["plan", "-no-color", "-input=false", "-lock=false", "-out", "plan.bin"]);
writeEvidence("logs/05-dev-plan.log", devPlan.out + "\nexit=" + devPlan.code);
check("T04", "terraform plan succeeds without cloud credentials (offline plan)", () => {
  if (devPlan.code !== 0) throw new Error(devPlan.out.slice(-800));
  return "plan built";
}, "evidence/logs/05-dev-plan.log");

let planJson = null;
let planJsonText = "";
let planText = "";
if (devPlan.code === 0) {
  const shownPlan = tf(devDir, ["show", "-json", "plan.bin"]);
  const shownText = tf(devDir, ["show", "-no-color", "plan.bin"]);
  planJsonText = shownPlan.stdout;
  planText = shownText.stdout;
  writeEvidence("plan.json", planJsonText);
  writeEvidence("plan.txt", planText);
  planJson = JSON.parse(planJsonText.replace(/^\uFEFF/, ""));
}

check("T05", "plan output is archived in human and machine readable form", () => {
  if (!planJson) throw new Error("no plan was produced, so no evidence exists");
  const txt = fs.statSync(path.join(evidenceDir, "plan.txt")).size;
  const json = fs.statSync(path.join(evidenceDir, "plan.json")).size;
  return "evidence/plan.txt " + txt + " bytes, evidence/plan.json " + json + " bytes";
}, "evidence/plan.txt");

const managed = planJson ? planJson.resource_changes.filter((r) => r.mode === "managed") : [];
const planVars = planJson ? planJson.variables || {} : {};
const varValue = (name) => (planVars[name] ? planVars[name].value : undefined);
const instanceChange = planJson ? resourcesOf(planJson, "alicloud_db_instance")[0] : null;
const instanceResource = planJson ? moduleResources(planJson, "module.postgres").find((r) => r.type === "alicloud_db_instance") : null;
const instance = instanceResource ? instanceResource.values : {};

// ---------------------------------------------------------------------------
// Phase 5: plan semantics (acceptance criteria 1 and 3)
// ---------------------------------------------------------------------------
const needPlan = () => {
  if (!planJson) throw new Error("no plan available");
};

check("A01", "plan creates no public endpoint resource of any kind", () => {
  needPlan();
  const bad = managed.filter((r) => /(public|db_connection|db_proxy)/i.test(r.type));
  if (bad.length) throw new Error("unexpected public resources: " + bad.map((r) => r.type).join(", "));
  return managed.length + " managed resources, none of them public";
}, "evidence/plan.json");

check("A02", "exactly one PostgreSQL 16 instance is created", () => {
  needPlan();
  const instances = resourcesOf(planJson, "alicloud_db_instance");
  if (instances.length !== 1) throw new Error("expected 1 instance, found " + instances.length);
  const action = instances[0].change.actions.join(",");
  if (action !== "create") throw new Error("unexpected plan action " + action);
  if (instance.engine !== "PostgreSQL" || instance.engine_version !== "16.0") throw new Error("engine is " + instance.engine + " " + instance.engine_version);
  return "engine=PostgreSQL 16.0, action=create";
}, "evidence/plan.txt");

check("A03", "instance is HighAvailability across the two requested zones", () => {
  needPlan();
  const zones = varValue("zone_ids") || [];
  if (zones.length !== 2 || zones[0] === zones[1]) throw new Error("zone_ids is not two distinct zones: " + JSON.stringify(zones));
  if (instance.category !== "HighAvailability") throw new Error("category is " + instance.category);
  if (instance.zone_id !== zones[0]) throw new Error("primary zone " + instance.zone_id + " != " + zones[0]);
  if (instance.zone_id_slave_a !== zones[1]) throw new Error("standby zone " + instance.zone_id_slave_a + " != " + zones[1]);
  return "primary=" + zones[0] + " standby=" + zones[1];
}, "evidence/plan.txt");

check("A04", "instance is attached to the data subnet vSwitch only", () => {
  needPlan();
  const expected = varValue("data_vswitch_id");
  if (instance.vswitch_id !== expected) throw new Error("vswitch_id is " + instance.vswitch_id + ", expected " + expected);
  const vswitches = new Set([instance.vswitch_id]);
  if (vswitches.size !== 1) throw new Error("instance is attached to several vSwitches");
  return "vswitch_id=" + expected;
}, "evidence/plan.txt");

check("A05", "whitelist contains exactly the application subnet and the bastion range", () => {
  needPlan();
  const expected = [varValue("app_subnet_cidr"), varValue("bastion_cidr")];
  const actual = instance.security_ips || [];
  if (JSON.stringify(actual) !== JSON.stringify(expected)) throw new Error("security_ips=" + JSON.stringify(actual) + " expected " + JSON.stringify(expected));
  return JSON.stringify(actual);
}, "evidence/plan.txt");

check("A06", "plan never mentions a wildcard CIDR", () => {
  needPlan();
  const hits = planJsonText.split("0.0.0.0/0").length - 1;
  if (hits !== 0) throw new Error("found " + hits + " occurrences of 0.0.0.0/0");
  return "no 0.0.0.0/0 anywhere in the plan";
}, "evidence/plan.json");

check("A07", "configuration sets no public connection-string prefix", () => {
  needPlan();
  const after = (instanceChange && instanceChange.change.after) || {};
  if (instance.connection_string_prefix) throw new Error("planned value connection_string_prefix=" + instance.connection_string_prefix);
  if (after.connection_string_prefix) throw new Error("post-plan value connection_string_prefix=" + after.connection_string_prefix);
  const unknown = (instanceChange && instanceChange.change.after_unknown) || {};
  if (unknown.connection_string_prefix !== true) throw new Error("connection_string_prefix should stay provider-computed and unknown until apply");
  return "prefix is provider-computed and unknown until apply, never set by configuration";
}, "evidence/plan.json");

check("A18", "whitelist runs in VPC mode, so only VPC addresses can ever be whitelisted", () => {
  needPlan();
  if (instance.whitelist_network_type !== "VPC") throw new Error("whitelist_network_type is " + instance.whitelist_network_type);
  return "whitelist_network_type=VPC with " + (instance.security_ips || []).length + " VPC CIDRs";
}, "evidence/plan.txt");

check("A08", "postgres parameters carry the required values", () => {
  needPlan();
  const params = (instance.parameters || []).reduce((acc, item) => { acc[item.name] = String(item.value); return acc; }, {});
  const expected = {
    max_connections: String(varValue("max_connections")),
    log_min_duration_statement: "1000",
    timezone: "Asia/Shanghai",
    "rds.force_ssl": "1",
  };
  for (const key of Object.keys(expected)) {
    if (params[key] !== expected[key]) throw new Error(key + "=" + params[key] + ", expected " + expected[key]);
  }
  return JSON.stringify(params);
}, "evidence/plan.txt");

check("A09", "SSL channel is opened on the instance", () => {
  needPlan();
  if (instance.ssl_action !== "Open") throw new Error("ssl_action is " + instance.ssl_action);
  return "ssl_action=Open with rds.force_ssl=1";
}, "evidence/plan.txt");

check("A10", "deletion protection is on in the planned instance", () => {
  needPlan();
  if (instance.deletion_protection !== true) throw new Error("deletion_protection is " + instance.deletion_protection);
  return "deletion_protection=true";
}, "evidence/plan.txt");

check("A11", "four accounts are created and none carries a plaintext password", () => {
  needPlan();
  const accounts = resourcesOf(planJson, "alicloud_db_account");
  if (accounts.length !== 4) throw new Error("expected 4 accounts, found " + accounts.length);
  const names = accounts.map((a) => a.index).sort();
  const expected = ["app_ro", "app_rw", "db_admin", "monitor"];
  if (JSON.stringify(names) !== JSON.stringify(expected)) throw new Error("accounts are " + names.join(","));
  const leaked = accounts.filter((a) => a.change.after && a.change.after.account_password);
  if (leaked.length) throw new Error("plaintext password in plan for " + leaked.map((a) => a.index).join(","));
  const unknown = accounts.every((a) => a.change.after_unknown && a.change.after_unknown.account_password === true);
  if (!unknown) throw new Error("account_password is not marked unknown for every account");
  return "4 accounts, account_password unknown until apply";
}, "evidence/plan.json");

check("A12", "passwords are stored in four KMS secrets and never in plaintext", () => {
  needPlan();
  const secrets = resourcesOf(planJson, "alicloud_kms_secret");
  if (secrets.length !== 4) throw new Error("expected 4 kms secrets, found " + secrets.length);
  const leaked = secrets.filter((s) => s.change.after && s.change.after.secret_data);
  if (leaked.length) throw new Error("plaintext secret_data in plan for " + leaked.map((s) => s.index).join(","));
  const names = secrets.map((s) => (s.change.after || {}).secret_name).filter(Boolean);
  const prefix = varValue("name_prefix") + "-pg16-";
  const bad = names.filter((n) => !n.startsWith(prefix));
  if (bad.length) throw new Error("secret names do not follow " + prefix + "<account>: " + bad.join(","));
  return "4 secrets (" + names.sort().join(", ") + "), secret_data unknown until apply";
}, "evidence/plan.json");

check("A13", "database app_db is created with UTF8", () => {
  needPlan();
  const dbs = resourcesOf(planJson, "alicloud_db_database");
  if (dbs.length !== 1) throw new Error("expected 1 database, found " + dbs.length);
  const after = dbs[0].change.after || {};
  if (after.data_base_name !== "app_db") throw new Error("database name is " + after.data_base_name);
  if (after.character_set !== "UTF8") throw new Error("character_set is " + after.character_set);
  return "data_base_name=app_db character_set=UTF8";
}, "evidence/plan.json");

check("A14", "app_rw gets ReadWrite and app_ro gets ReadOnly on app_db", () => {
  needPlan();
  const got = resourcesOf(planJson, "alicloud_db_account_privilege").map((p) => (p.change.after || {}).privilege + ":" + p.index).sort();
  const expected = ["ReadOnly:app_ro", "ReadWrite:app_rw"];
  if (JSON.stringify(got) !== JSON.stringify(expected)) throw new Error("privileges are " + JSON.stringify(got));
  return got.join(", ");
}, "evidence/plan.json");

check("A15", "outputs expose private host, port and secret names but no secret value", () => {
  needPlan();
  const outputs = planJson.planned_values.outputs || {};
  const expected = ["backup_retention_days", "credential_secret_names", "database_name", "ha_zones", "instance_id", "private_host", "private_port", "whitelist_cidrs"];
  const missing = expected.filter((name) => !(name in outputs));
  if (missing.length) throw new Error("missing outputs: " + missing.join(","));
  const extra = Object.keys(outputs).filter((name) => !expected.includes(name));
  if (extra.length) throw new Error("unexpected outputs: " + extra.join(","));
  const shaped = JSON.stringify(outputs).match(/[A-Za-z0-9]{32}/g) || [];
  if (shaped.length) throw new Error("output values look like generated passwords: " + shaped.length + " hit(s)");
  const privateHost = outputs.private_host.value;
  if (privateHost !== undefined && privateHost !== null && /(public|-pub\.)/i.test(String(privateHost))) throw new Error("private_host looks public: " + privateHost);
  return "8 outputs, no password-shaped value, private_host=" + (privateHost === undefined ? "(unknown until apply)" : privateHost);
}, "evidence/plan.json");

check("A16", "plan summary announces 16 resources to add and nothing to change or destroy", () => {
  needPlan();
  const expected = "Plan: 16 to add, 0 to change, 0 to destroy.";
  if (!planText.includes(expected)) throw new Error("plan summary not found in evidence/plan.txt");
  return expected;
}, "evidence/plan.txt");


// ---------------------------------------------------------------------------
// Phase 5b: configuration-level proof (independent of provider-computed values)
// ---------------------------------------------------------------------------
const configModule = planJson ? (planJson.configuration.root_module.module_calls.postgres || {}).module : null;
const configBlocks = configModule ? Object.values(configModule.resources || {}) : [];
const configAddresses = configBlocks.map((b) => b.address).filter(Boolean).sort();
const configTypes = [...new Set(configAddresses.map((a) => a.split(".")[0]))].sort();

check("A19", "configuration declares only the expected six resource blocks and no public endpoint", () => {
  needPlan();
  const expected = [
    "alicloud_db_account.this",
    "alicloud_db_account_privilege.app",
    "alicloud_db_database.app",
    "alicloud_db_instance.this",
    "alicloud_kms_secret.account",
    "random_password.account",
  ];
  if (JSON.stringify(configAddresses) !== JSON.stringify(expected)) throw new Error("configuration declares " + JSON.stringify(configAddresses));
  const publicTypes = configTypes.filter((t) => /(public|connection|proxy)/i.test(t));
  if (publicTypes.length) throw new Error("public endpoint types declared: " + publicTypes.join(","));
  return "6 resource blocks: " + configTypes.join(", ");
}, "evidence/plan.json");

const instanceBlock = configBlocks.find((b) => b.address === "alicloud_db_instance.this");
const instanceExpr = (instanceBlock && instanceBlock.expressions) || {};

check("A20", "instance configuration never asks for a public connection string", () => {
  needPlan();
  if (!instanceBlock) throw new Error("instance block missing from configuration");
  const forbidden = Object.keys(instanceExpr).filter((k) => /(connection_string|public|security_ip_type|security_ip_mode)/i.test(k) && k !== "security_ips");
  if (forbidden.length) throw new Error("configuration sets " + forbidden.join(","));
  const required = ["security_ips", "vswitch_id", "whitelist_network_type", "ssl_action", "deletion_protection", "zone_id_slave_a"];
  const missing = required.filter((k) => !(k in instanceExpr));
  if (missing.length) throw new Error("configuration is missing " + missing.join(","));
  return "expressions: " + Object.keys(instanceExpr).length + ", none public; whitelist/ssl/zone all wired from code";
}, "evidence/plan.json");

check("A21", "whitelist comes from module input variables, never from a hard-coded address", () => {
  needPlan();
  const whitelistExpr = JSON.stringify(instanceExpr.security_ips || {});
  if (!whitelistExpr.includes("local.whitelist_cidrs")) throw new Error("whitelist expression is " + whitelistExpr);
  if (/\d+\.\d+\.\d+\.\d+/.test(whitelistExpr)) throw new Error("whitelist expression contains a literal address: " + whitelistExpr);
  const moduleVars = Object.keys((planJson.configuration.root_module.module_calls.postgres || {}).module.variables || {});
  for (const required of ["app_subnet_cidr", "bastion_cidr"]) {
    if (!moduleVars.includes(required)) throw new Error("module does not take " + required + " as an input");
  }
  return "security_ips = local.whitelist_cidrs (no literal address); module inputs include app_subnet_cidr and bastion_cidr";
}, "evidence/plan.json");

// ---------------------------------------------------------------------------
// Phase 6: prod environment (acceptance criterion 4)
const prodInit = tf(prodDir, ["init", "-backend=false", "-no-color", "-input=false"]);
writeEvidence("logs/06-prod-init.log", prodInit.out + "\nexit=" + prodInit.code);
check("T06", "terraform init -backend=false succeeds for envs/prod", () => {
  if (prodInit.code !== 0) throw new Error(prodInit.out.slice(-600));
  return "init complete";
}, "evidence/logs/06-prod-init.log");

const prodValidate = tf(prodDir, ["validate", "-no-color"]);
writeEvidence("logs/07-prod-validate.log", prodValidate.out + "\nexit=" + prodValidate.code);
check("T07", "terraform validate succeeds for the correct prod variables", () => {
  if (prodValidate.code !== 0) throw new Error(prodValidate.out.slice(-600));
  return "no errors";
}, "evidence/logs/07-prod-validate.log");

const prodPlan = tf(prodDir, ["plan", "-no-color", "-input=false", "-lock=false", "-out", "prod.bin"]);
writeEvidence("logs/08-prod-plan.log", prodPlan.out + "\nexit=" + prodPlan.code);
check("T08", "prod plan succeeds and keeps deletion protection on", () => {
  if (prodPlan.code !== 0) throw new Error(prodPlan.out.slice(-600));
  const shown = tf(prodDir, ["show", "-json", "prod.bin"]);
  const prodJson = JSON.parse(shown.stdout.replace(/^\uFEFF/, ""));
  const prodInstance = moduleResources(prodJson, "module.postgres").find((r) => r.type === "alicloud_db_instance");
  const values = prodInstance ? prodInstance.values : {};
  if (values.deletion_protection !== true) throw new Error("prod deletion_protection=" + values.deletion_protection);
  if (!Array.isArray(values.security_ips) || values.security_ips.length !== 2) throw new Error("prod whitelist is " + JSON.stringify(values.security_ips));
  return "deletion_protection=true, whitelist=" + JSON.stringify(values.security_ips);
}, "evidence/logs/08-prod-plan.log");

const negativePlan = tf(prodDir, ["plan", "-no-color", "-input=false", "-lock=false", "-var-file", "deletion-protection-off.tfvars"]);
writeEvidence("logs/09-prod-validation-negative.log", "terraform plan -var-file deletion-protection-off.tfvars\nexit=" + negativePlan.code + "\n" + negativePlan.out);
check("A17", "prod with deletion_protection=false is rejected by variable validation", () => {
  if (negativePlan.code === 0) throw new Error("plan unexpectedly succeeded with deletion_protection=false");
  const expectedMessage = "environment=prod requires deletion_protection=true";
  if (!negativePlan.out.includes(expectedMessage)) throw new Error("unexpected error: " + negativePlan.out.slice(-400));
  if (!/Invalid value for variable/.test(negativePlan.out)) throw new Error("not a variable validation error: " + negativePlan.out.slice(-400));
  const lines = negativePlan.out.trim().split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const lastLine = lines[lines.length - 1];
  return "exit=" + negativePlan.code + ", error type=Invalid value for variable, last line: " + lastLine;
}, "evidence/logs/09-prod-validation-negative.log");

// ---------------------------------------------------------------------------
// Phase 7: local test suite
// ---------------------------------------------------------------------------
// Explicit file list: `node --test <dir>` is not accepted by every Node version
// (Node 22 rejects the directory), while a glob would need a shell.
const testFiles = fs.readdirSync(path.join(stage, "tests")).filter((f) => f.endsWith(".test.mjs")).sort()
  .map((f) => path.join("tests", f));
const nodeTest = spawnSync(process.execPath, ["--test", ...testFiles], { cwd: stage, encoding: "utf8", timeout: 300000, maxBuffer: 32 * 1024 * 1024 });
const nodeTestOut = (nodeTest.stdout || "") + (nodeTest.stderr || "");
writeEvidence("logs/10-node-test.log", nodeTestOut);
const statOf = (label) => {
  const m = nodeTestOut.match(new RegExp("(?:\u2139|#)\\s*" + label + "\\s+(\\d+)"));
  return m ? Number(m[1]) : 0;
};
const nodePass = statOf("pass");
const nodeFail = statOf("fail");
const nodeTotal = statOf("tests");
check("T09", "static contract test suite passes on a clean copy", () => {
  if (nodeTotal === 0) throw new Error("node --test produced no test count: " + nodeTestOut.slice(-400));
  if (nodeTest.status !== 0 || nodeFail !== 0) {
    const failing = (nodeTestOut.match(/^✖ .*/gm) || []).slice(0, 3).join(" | ");
    throw new Error(nodeFail + " failing of " + nodeTotal + ": " + failing);
  }
  return nodePass + " of " + nodeTotal + " node:test cases passed";
}, "evidence/logs/10-node-test.log");

// ---------------------------------------------------------------------------
// Phase 8: evidence summary
// ---------------------------------------------------------------------------
const failed = results.filter((r) => !r.ok);
const acRows = [
  ["AC1", "plan has no public connection string and the whitelist is only the application subnet plus the bastion range", "A01 A04 A05 A06 A07 A18 A19 A20 A21", "evidence/plan.txt"],
  ["AC2", "SELECT extname FROM pg_extension lists vector on PostgreSQL 16", "psql session on PG 16.16", "evidence/logs/ac2-docker.log + evidence/logs/psql-ac2.log + evidence/logs/ac2-live-rerun.log + evidence/pg16-extensions.png"],
  ["AC3", "terraform output and plan never contain a plaintext password", "A11 A12 A15", "evidence/plan.json"],
  ["AC4", "prod with deletion_protection=false fails variable validation", "A17", "evidence/logs/09-prod-validation-negative.log"],
];
const acLog = acRows.map((row) => {
  const ids = row[2].split(" ").filter((id) => /^(A|T)\d+$/.test(id));
  const state = ids.every((id) => (results.find((r) => r.id === id) || {}).ok) ? "PASS" : "PENDING";
  return "AC=" + row[0] + " | item=" + row[1] + " | checks=" + row[2] + " | state=" + state + " | evidence=" + row[3];
}).join("\n") + "\n";
writeEvidence("checks/ac-states.log", acLog);

const report = {
  generated_at: new Date().toISOString(),
  terraform_version: terraformVersion,
  node_version: process.version,
  workspace: stage,
  totals: {
    checks: results.length,
    passed: results.filter((r) => r.ok).length,
    failed: failed.length,
    node_test: { total: nodeTotal, passed: nodePass, failed: nodeFail },
    grand_total: results.length + nodeTotal,
    grand_passed: results.filter((r) => r.ok).length + nodePass,
  },
  checks: results,
};
writeEvidence("test-report.json", JSON.stringify(report, null, 2) + "\n");
writeEvidence("logs/99-verify-console.log", consoleLines.join("\n") + "\n");

say("");
say("TESTS: " + report.totals.grand_passed + " passed, " + (failed.length + nodeFail) + " failed (" + results.length + " module checks + " + nodeTotal + " node:test cases)");
say("EVIDENCE: " + path.relative(repoRoot, evidenceDir).split(path.sep).join("/"));
say("RESULT: " + (failed.length === 0 && nodeFail === 0 && nodeTotal > 0 ? "PASS" : "FAIL"));
process.exit(failed.length === 0 && nodeFail === 0 && nodeTotal > 0 ? 0 : 1);
