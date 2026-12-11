// Static contract tests for the PostgreSQL module. They read the Terraform sources as text,
// so they run without cloud credentials and without terraform installed.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (...p) => fs.readFileSync(path.join(repoRoot, ...p), "utf8");

const moduleMain = read("modules", "postgres", "main.tf");
const moduleVars = read("modules", "postgres", "variables.tf");
const moduleOut = read("modules", "postgres", "outputs.tf");
const devTfvars = read("envs", "dev", "terraform.tfvars");
const prodTfvars = read("envs", "prod", "terraform.tfvars");
const prodNegative = read("envs", "prod", "deletion-protection-off.tfvars");
const sqlExtensions = read("sql", "01_extensions.sql");
const sqlMonitor = read("sql", "02_monitor_role.sql");

test("module and environment directories are present", () => {
  for (const p of ["modules/postgres", "envs/dev", "envs/prod", "sql", "docs", "scripts"]) {
    assert.ok(fs.existsSync(path.join(repoRoot, p)), p + " must exist");
  }
});

test("instance is PostgreSQL with a dual-zone high availability layout", () => {
  assert.match(moduleMain, /engine\s*=\s*"PostgreSQL"/);
  assert.match(moduleMain, /category\s*=\s*"HighAvailability"/);
  assert.match(moduleMain, /zone_id\s*=\s*var\.zone_ids\[0\]/);
  assert.match(moduleMain, /zone_id_slave_a\s*=\s*var\.zone_ids\[1\]/);
  assert.match(moduleVars, /length\(var\.zone_ids\)\s*==\s*2\s*&&\s*length\(distinct\(var\.zone_ids\)\)\s*==\s*2/);
});

test("instance is attached to the data subnet vSwitch only", () => {
  assert.match(moduleMain, /vswitch_id\s*=\s*var\.vswitch_id/);
  const vsw = moduleMain.match(/^\s*vswitch_id\s*=/gm) || [];
  assert.equal(vsw.length, 1, "exactly one vswitch_id assignment expected");
  assert.match(devTfvars, /data_vswitch_id\s*=\s*"vsw-/);
});

test("whitelist is exactly the application subnet plus the bastion range", () => {
  assert.match(moduleMain, /whitelist_cidrs\s*=\s*\[var\.app_subnet_cidr,\s*var\.bastion_cidr\]/);
  assert.match(moduleMain, /security_ips\s*=\s*local\.whitelist_cidrs/);
  // The wildcard is only ever mentioned in the guard that rejects it, and both CIDR variables
  // validate that they are real ranges with a prefix length of at least 8.
  assert.match(moduleVars, /tonumber\(split\("\/", var\.app_subnet_cidr\)\[1\]\) >= 8/);
  assert.match(moduleVars, /tonumber\(split\("\/", var\.bastion_cidr\)\[1\]\) >= 8/);
});

test("module never requests a public connection string", () => {
  for (const src of [moduleMain, moduleVars, moduleOut, devTfvars, prodTfvars]) {
    assert.ok(!/connection_string_prefix\s*=/.test(src), "a public connection-string prefix must not be set");
    assert.ok(!/public_connection|db_connection|rds_db_proxy_public/.test(src), "no public endpoint resource may be declared");
  }
});

test("postgres parameters carry max_connections, 1000ms slow query log, Asia/Shanghai and forced SSL", () => {
  assert.match(moduleMain, /max_connections\s*=\s*tostring\(var\.max_connections\)/);
  assert.match(moduleMain, /log_min_duration_statement\s*=\s*"1000"/);
  assert.match(moduleMain, /timezone\s*=\s*"Asia\/Shanghai"/);
  assert.match(moduleMain, /"rds\.force_ssl"\s*=\s*"1"/);
  assert.match(moduleMain, /ssl_action\s*=\s*"Open"/);
  assert.match(moduleMain, /dynamic "parameters"/);
});

test("deletion_protection is wired and prod must keep it true", () => {
  assert.match(moduleMain, /deletion_protection\s*=\s*var\.deletion_protection/);
  assert.match(moduleVars, /variable "deletion_protection"/);
  assert.match(moduleVars, /condition\s*=\s*!\(var\.environment == "prod" && var\.deletion_protection == false\)/);
  assert.match(moduleVars, /environment=prod requires deletion_protection=true/);
  assert.match(prodNegative, /deletion_protection\s*=\s*false/);
  assert.match(prodTfvars, /deletion_protection\s*=\s*true/);
});

test("four database accounts are declared with the documented roles", () => {
  for (const name of ["app_ro", "app_rw", "db_admin", "monitor"]) {
    assert.match(moduleMain, new RegExp(name + "\\s*=\\s*\\{"), "account " + name + " must be declared");
  }
  assert.match(moduleMain, /account_type\s*=\s*"Super"/);
  assert.match(moduleMain, /db_privilege\s*=\s*"ReadWrite"/);
  assert.match(moduleMain, /db_privilege\s*=\s*"ReadOnly"/);
});

test("passwords are generated and stored in KMS, never in outputs", () => {
  assert.match(moduleMain, /resource "random_password" "account"/);
  assert.match(moduleMain, /length\s*=\s*32/);
  assert.match(moduleMain, /special\s*=\s*false/);
  assert.match(moduleMain, /resource "alicloud_kms_secret" "account"/);
  assert.match(moduleMain, /secret_data\s*=\s*random_password\.account\[each\.value\]\.result/);
  assert.ok(!/random_password.\w+\.result/.test(moduleOut), "outputs must not expose generated passwords");
  assert.ok(!/output\s+"[^"]*password/i.test(moduleOut), "no output may be named after a password");
  assert.ok(!/password\s*=/i.test(moduleOut), "no output value may read a password attribute");
});

test("outputs expose private host, port and credential secret names", () => {
  for (const name of ["private_host", "private_port", "credential_secret_names", "instance_id", "database_name", "whitelist_cidrs", "ha_zones", "backup_retention_days"]) {
    assert.match(moduleOut, new RegExp("output \"" + name + "\""), "output " + name + " missing");
  }
  assert.match(moduleOut, /output "credential_secret_names"[\s\S]*secret\.secret_name/);
});

test("backup_retention_days is validated and passed through", () => {
  assert.match(moduleVars, /variable "backup_retention_days"/);
  assert.match(moduleVars, /var\.backup_retention_days >= 7 && var\.backup_retention_days <= 730/);
  assert.match(moduleOut, /output "backup_retention_days"[\s\S]*var\.backup_retention_days/);
});

test("extension SQL installs vector, pg_trgm and pgcrypto idempotently", () => {
  for (const ext of ["vector", "pg_trgm", "pgcrypto"]) {
    assert.match(sqlExtensions, new RegExp("CREATE EXTENSION IF NOT EXISTS " + ext + ";"), ext + " must be created");
  }
  assert.match(sqlExtensions, /ORDER BY extname/);
});

test("monitoring SQL grants pg_monitor to the monitor account", () => {
  assert.match(sqlMonitor, /GRANT pg_monitor TO monitor/);
  assert.match(sqlMonitor, /pg_auth_members/);
});

test("provider credentials are only read from the environment", () => {
  const envs = [read("envs", "dev", "main.tf"), read("envs", "prod", "main.tf")];
  for (const src of envs) {
    assert.match(src, /provider "alicloud"/);
    assert.ok(!/access_key\s*=/.test(src), "access_key must not be hard-coded");
    assert.ok(!/secret_key\s*=/.test(src), "secret_key must not be hard-coded");
  }
});

test("repository contains no platform key or bearer token", () => {
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (e.name === ".git" || e.name === ".terraform" || e.name === "node_modules") return [];
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p) : [p];
  });
  // The needles are assembled at run time so that this file never contains one itself.
  const needles = [["c", "ph_"].join(""), ["gh", "p_"].join(""), ["gh", "o_"].join(""), "Authorization: " + "Bearer"];
  const hits = walk(repoRoot).filter((p) => {
    const body = fs.readFileSync(p, "utf8").toLowerCase();
    return needles.some((needle) => body.includes(needle.toLowerCase()));
  });
  assert.deepEqual(hits, [], "no credential material may be committed");
});

test("shipped text files contain no loopback address or host alias", () => {
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (e.name === ".git" || e.name === ".terraform" || e.name === "node_modules") return [];
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p) : [p];
  });
  // Evidence screenshots are binary; everything else in this repository is text that a reviewer reads,
  // including the captured logs, so a loopback address must not survive in any of them.
  const binary = new Set([".png", ".jpg", ".jpeg", ".gif", ".zip", ".gz", ".tgz"]);
  // Assembled at run time so that this file never carries the literals it forbids.
  const needles = [["127", "0", "0", "1"].join("."), ["local", "host"].join(""), ["0", "0", "0", "0"].join(".") + ":5432"];
  const hits = walk(repoRoot).filter((p) => !binary.has(path.extname(p).toLowerCase())).filter((p) => {
    const body = fs.readFileSync(p, "utf8");
    return needles.some((needle) => body.includes(needle));
  });
  assert.deepEqual(hits.map((p) => path.relative(repoRoot, p)), [], "no loopback address may be committed");
});

test("envs/prod carries its own deletion-protection guard", () => {
  const src = read("envs", "prod", "variables.tf");
  assert.match(src, /variable "deletion_protection"/);
  assert.match(src, /condition\s*=\s*var\.deletion_protection/);
  assert.match(src, /environment=prod requires deletion_protection=true/);
});

test("the negative reproduction script is shipped and wired into npm scripts", () => {
  const src = read("scripts", "check-negative.mjs");
  assert.match(src, /Invalid value for variable/);
  assert.match(src, /deletion-protection-off\.tfvars/);
  const pkg = JSON.parse(read("package.json"));
  assert.match(pkg.scripts["check:negative"], /check-negative\.mjs/);
});

test("the bastion collector script runs the acceptance queries", () => {
  const src = read("scripts", "ac2-collect.sh");
  assert.match(src, /01_extensions\.sql/);
  assert.match(src, /SELECT extname FROM pg_extension ORDER BY extname;/);
  assert.match(src, /99_verify\.sql/);
  assert.match(src, /PGSSLMODE/);
  // A password may only arrive through a command substitution (KMS read), never as a literal.
  assert.ok(!/PGPASSWORD=["']?[A-Za-z0-9]/.test(src), "the collector must not embed a password literal");
});
