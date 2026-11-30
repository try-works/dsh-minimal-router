
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import o from "gpt-tokenizer/encoding/o200k_base";
const T = (s) => o.encode(s).length;
const sh = (c) => execSync(c, { encoding: "utf8", maxBuffer: 1 << 26 });

const before = sh("git -C /Users/erik/DEV/dsh-local-router show HEAD:AGENTS.md");
const after = readFileSync("/Users/erik/DEV/dsh-local-router/AGENTS.md", "utf8");
console.log("tokens before:", T(before), "after:", T(after), "delta:", T(after) - T(before), "(" + (((T(after) - T(before)) / T(before)) * 100).toFixed(1) + "%)");
console.log("bytes before:", Buffer.byteLength(before), "after:", Buffer.byteLength(after));

// markdown table well-formedness
const lines = after.split("\n");
const tables = [];
let cur = null;
lines.forEach((l, i) => {
  if (/^\s*\|/.test(l)) { if (!cur) { cur = { start: i + 1, rows: [] }; tables.push(cur); } cur.rows.push(l); }
  else cur = null;
});
let bad = 0;
for (const t of tables) {
  const cols = t.rows.map((r) => (r.match(/\|/g) || []).length);
  const ok = cols.every((c) => c === cols[0]) && t.rows.length >= 3 && /^\s*\|[-|:\s]+\|\s*$/.test(t.rows[1]);
  if (!ok) { bad++; console.log("BAD TABLE at line", t.start, cols.join(",")); }
}
console.log("tables:", tables.length, "malformed:", bad, "| rows:", tables.map((t) => t.rows.length - 2).join(", "));

// fact parity: identifiers with digits / camel / paths / page ids
const ids = (s) => new Set((s.match(/[A-Za-z0-9_@]+(?:[._@/:-][A-Za-z0-9_@.-]+)*/g) || []).filter((w) => /[0-9]|[A-Z]|\//.test(w) && w.length > 3));
const bi = ids(before), ai = ids(after);
const gone = [...bi].filter((w) => !ai.has(w));
const added = [...ai].filter((w) => !bi.has(w));
console.log("identifiers before:", bi.size, "after:", ai.size);
console.log("no longer present (" + gone.length + "):", gone.join(" "));
console.log("new (" + added.length + "):", added.join(" "));

// leftover checks
console.log("trailing whitespace lines:", lines.filter((l) => /[ \t]+$/.test(l)).length);
console.log("consecutive blank lines:", after.split(/\n\n\n/).length - 1);
