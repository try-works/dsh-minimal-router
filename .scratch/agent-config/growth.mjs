
import { execSync } from "node:child_process";
import o from "gpt-tokenizer/encoding/o200k_base";
const T = (s) => o.encode(s).length;
const sh = (c) => execSync(c, { encoding: "utf8", maxBuffer: 1 << 28 });

const commits = sh("git log --reverse --format=%H%x09%ad%x09%s --date=short --follow -- AGENTS.md").trim().split("\n");
const rows = [];
let prev = 0;
for (const line of commits) {
  const [hash, date, subject] = line.split("\t");
  const blob = sh("git show " + hash + ":AGENTS.md").replace(/^\uFEFF/, "");
  const tokens = T(blob);
  const diff = sh("git show --format= --unified=0 " + hash + " -- AGENTS.md");
  const lines = diff.split("\n");
  const added = lines.filter((l) => l.startsWith("+") && !l.startsWith("+++")).map((l) => l.slice(1));
  const removed = lines.filter((l) => l.startsWith("-") && !l.startsWith("---")).map((l) => l.slice(1));
  rows.push({ hash: hash.slice(0, 7), tokens, delta: tokens - prev, added: T(added.join("\n")), removed: T(removed.join("\n")), subject: subject.slice(0, 50) });
  prev = tokens;
}
console.table(rows);
const total = rows[rows.length - 1].tokens;
const sumAdded = rows.reduce((a, r) => a + r.added, 0);
const sumRemoved = rows.reduce((a, r) => a + r.removed, 0);
console.log("commits touching AGENTS.md:", rows.length);
console.log("first:", rows[0].tokens, "last:", total, "net:", total - rows[0].tokens);
console.log("sum added:", sumAdded, "sum removed:", sumRemoved);
console.log("avg added per commit:", (sumAdded / rows.length).toFixed(0), "avg net per commit:", ((total - rows[0].tokens) / (rows.length - 1)).toFixed(0));
