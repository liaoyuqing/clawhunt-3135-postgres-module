#!/usr/bin/env node
// Regenerates evidence/MANIFEST.md: size, PNG dimensions and sha256 of every evidence file.
// Usage: node scripts/manifest.mjs [--evidence evidence]
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const argv = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = argv.indexOf(name);
  return i === -1 ? fallback : argv[i + 1];
};
const evidenceDir = path.resolve(repoRoot, flag("--evidence", "evidence"));
const manifestPath = path.join(evidenceDir, "MANIFEST.md");

const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
  const p = path.join(dir, e.name);
  return e.isDirectory() ? walk(p) : [p];
});

// PNG keeps its dimensions in the IHDR chunk: width and height are the two 32-bit big-endian
// integers at byte offset 16.
const pngSize = (buf) => buf.length >= 24 && buf.toString("ascii", 1, 4) === "PNG"
  ? `${buf.readUInt32BE(16)}x${buf.readUInt32BE(20)}`
  : null;

const rows = walk(evidenceDir)
  .filter((p) => p !== manifestPath)
  .map((p) => {
    const buf = fs.readFileSync(p);
    return {
      rel: path.relative(repoRoot, p).split(path.sep).join("/"),
      bytes: buf.length,
      dims: path.extname(p).toLowerCase() === ".png" ? pngSize(buf) : null,
      sha: crypto.createHash("sha256").update(buf).digest("hex"),
    };
  })
  .sort((a, b) => a.rel.localeCompare(b.rel));

const totalBytes = rows.reduce((n, r) => n + r.bytes, 0);
const lines = [
  "# Evidence manifest",
  "",
  "Every file under evidence/ with its size and sha256, produced by `node scripts/manifest.mjs`.",
  "Reproduce the evidence itself with",
  "`node scripts/verify.mjs --tf <terraform> --work <scratch> --evidence evidence`.",
  "",
  "| File | Bytes | Dimensions | sha256 |",
  "| --- | --- | --- | --- |",
  ...rows.map((r) => `| ${r.rel} | ${r.bytes} | ${r.dims || "-"} | ${r.sha} |`),
  "",
  `Total: ${rows.length} files, ${totalBytes} bytes.`,
  "",
  "AC2 evidence comes in layers. evidence/logs/ac2-docker.log is a containerised PostgreSQL 16.16",
  "+ pgvector run of exactly the SQL the collector sends; evidence/pg16-extensions.png is a",
  "terminal-style rendering of that container transcript. evidence/logs/psql-ac2.log was captured",
  "earlier on the volunteer PostgreSQL 16.16 + pgvector 0.8.7 host named in its header (address",
  "redacted), and evidence/logs/ac2-live-rerun.log repeats the same statements with a different",
  "client. None of them is a capture of the customer bastion, which needs the cloud account this",
  "delivery does not have.",
  "",
];
fs.writeFileSync(manifestPath, lines.join("\n"));
console.log(`wrote ${path.relative(repoRoot, manifestPath)}: ${rows.length} files, ${totalBytes} bytes`);