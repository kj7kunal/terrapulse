#!/usr/bin/env node
// Sum Claude Code token usage for this project's agent sessions.
// Usage: node scripts/token-usage.mjs [--since <ISO|last-commit>] [--session <id>] [--all-sessions] [--trailer]
// With --since, all sessions of this project are read unless --session is given.
// Reads ~/.claude/projects/<cwd-slug>/<session>.jsonl and <session>/subagents/*.jsonl.
// No dependencies. Reads local files only.
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, basename } from "node:path";
import { homedir } from "node:os";
import { execSync } from "node:child_process";

const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const flag = (name) => args.includes(name);

const projDir = join(homedir(), ".claude", "projects", process.cwd().replace(/[^A-Za-z0-9]/g, "-"));
if (!existsSync(projDir)) { console.error(`No transcripts at ${projDir}`); process.exit(1); }

const fail = (msg) => { console.error(`token-usage: ${msg}`); process.exit(1); };

let since = opt("--since");
if (since === "last-commit") {
  try { since = execSync("git log -1 --format=%cI", { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim(); }
  catch { fail("cannot read the last commit time (git log failed)"); }
  if (!since) fail("the repository has no commits");
}
const sinceMs = since ? Date.parse(since) : -Infinity;
if (Number.isNaN(sinceMs)) fail(`invalid --since value: ${since}`);

const sessions = readdirSync(projDir).filter((f) => f.endsWith(".jsonl")).map((f) => f.slice(0, -6))
  .sort((a, b) => statSync(join(projDir, `${b}.jsonl`)).mtimeMs - statSync(join(projDir, `${a}.jsonl`)).mtimeMs);
// A time window can span several sessions, so it reads all of them. --session still selects one.
const chosen = opt("--session") ? [opt("--session")]
  : flag("--all-sessions") || since ? sessions : [sessions[0]];

const zero = () => ({ requests: 0, input: 0, cacheWrite: 0, cacheRead: 0, output: 0 });
const add = (t, u) => {
  t.requests += 1; t.input += u.input_tokens ?? 0; t.cacheWrite += u.cache_creation_input_tokens ?? 0;
  t.cacheRead += u.cache_read_input_tokens ?? 0; t.output += u.output_tokens ?? 0;
};

function sumFile(path) {
  const byReq = new Map(); // one API request can span several transcript lines; keep the last usage seen
  for (const line of readFileSync(path, "utf8").split("\n")) {
    if (!line.includes('"usage"')) continue;
    let o; try { o = JSON.parse(line); } catch { continue; }
    const u = o.message?.usage; if (!u) continue;
    if (Date.parse(o.timestamp) < sinceMs) continue;
    byReq.set(o.requestId ?? o.message?.id ?? o.uuid, { u, model: o.message?.model ?? "?" });
  }
  const total = zero(); const models = new Set();
  for (const { u, model } of byReq.values()) { add(total, u); models.add(model); }
  return { total, models: [...models] };
}

const rows = [];
for (const s of chosen) {
  rows.push({ name: `main:${s.slice(0, 8)}`, ...sumFile(join(projDir, `${s}.jsonl`)) });
  const subDir = join(projDir, s, "subagents");
  if (!existsSync(subDir)) continue;
  for (const f of readdirSync(subDir).filter((f) => f.endsWith(".jsonl"))) {
    let label = basename(f, ".jsonl");
    try { const m = JSON.parse(readFileSync(join(subDir, `${label}.meta.json`), "utf8")); label = m.description ?? m.agentType ?? label; } catch {}
    const r = sumFile(join(subDir, f));
    if (r.total.requests) rows.push({ name: `sub:${label}`, ...r });
  }
}

const grand = zero();
for (const r of rows) for (const k of Object.keys(grand)) grand[k] += r.total[k];
const fmt = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(2)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}k` : `${n}`);
const line = (t) => `in ${fmt(t.input)} | cache-write ${fmt(t.cacheWrite)} | cache-read ${fmt(t.cacheRead)} | out ${fmt(t.output)} | ${t.requests} req`;

if (flag("--trailer")) {
  const top = [...rows].sort((a, b) => (b.total.cacheWrite + b.total.output * 5) - (a.total.cacheWrite + a.total.output * 5))[0];
  console.log(`Token-Usage: ${line(grand)}${since ? ` (since ${since})` : ""}`);
  if (top) console.log(`Token-Top-Consumer: ${top.name} (${line(top.total)})`);
} else {
  console.log(`Window: ${since ?? "whole session"}  Sessions: ${chosen.join(", ")}`);
  for (const r of rows) console.log(`${r.name.padEnd(48)} ${line(r.total)}  [${r.models.join(",")}]`);
  console.log(`${"TOTAL".padEnd(48)} ${line(grand)}`);
}
