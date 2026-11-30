
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import o from "gpt-tokenizer/encoding/o200k_base";
const T = (s) => o.encode(s).length;
const sh = (c) => execSync(c, { encoding: "utf8", maxBuffer: 1 << 28 });

const commits = sh("git log --reverse --format=%H%x09%s --follow -- AGENTS.md").trim().split("\n");
const rev = [], add = [];
for (const line of commits.slice(1)) {
  const [hash, subject] = line.split("\t");
  const diff = sh("git show --format= --unified=0 " + hash + " -- AGENTS.md");
  const ls = diff.split("\n");
  const plus = ls.filter((l) => l.startsWith("+") && !l.startsWith("+++")).map((l) => l.slice(1)).join("\n");
  const minus = ls.filter((l) => l.startsWith("-") && !l.startsWith("---")).map((l) => l.slice(1)).join("\n");
  const row = { hash: hash.slice(0, 7), added: T(plus), removed: T(minus), subject: subject.slice(0, 46) };
  (row.removed > 0 ? rev : add).push(row);
}
const sum = (a, k) => a.reduce((n, r) => n + r[k], 0);
console.log("ADDITION-ONLY commits:", add.length, "added:", sum(add, "added"), "removed:", sum(add, "removed"));
console.log("REVISION commits:     ", rev.length, "added:", sum(rev, "added"), "removed:", sum(rev, "removed"));
console.table(rev);

// duplication inside the phase-1 agent.config.json: how many scalar values repeat?
const cfg = JSON.parse(readFileSync(".scratch/agent-config/agent.config.json", "utf8"));
const vals = [];
const walk = (v) => { if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === "object") Object.values(v).forEach(walk); else if (typeof v === "string") vals.push(v); };
walk(cfg);
const norm = (s) => s.toLowerCase().replace(/[^a-z0-9 ]/g, "").replace(/\s+/g, " ").trim();
const counts = new Map();
for (const v of vals) if (v.length > 12) counts.set(norm(v), (counts.get(norm(v)) ?? 0) + 1);
const dupes = [...counts].filter(([, n]) => n > 1);
const redundantTokens = dupes.reduce((n, [v, c]) => n + (c - 1) * T(v), 0);
console.log("json scalar values:", vals.length, "repeated values:", dupes.length, "redundant tokens:", redundantTokens);
console.log("top repeats:");
for (const [v, c] of dupes.sort((a, b) => b[1] - a[1]).slice(0, 6)) console.log("  x" + c, v.slice(0, 90));
