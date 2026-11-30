
import { execSync } from "node:child_process";
import o from "gpt-tokenizer/encoding/o200k_base";
const T = (s) => o.encode(s).length;
const diff = execSync("git -C /Users/erik/DEV/dsh-local-router diff --unified=0 AGENTS.md", { encoding: "utf8" });
const hunks = diff.split(/^@@.*@@.*$/m).slice(1);
const names = ["read order table", "stack pins dedupe", "packages table", "plugins table", "gates table", "P0 dedupe"];
let net = 0;
hunks.forEach((h, i) => {
  const plus = h.split("\n").filter((l) => l.startsWith("+")).map((l) => l.slice(1)).join("\n");
  const minus = h.split("\n").filter((l) => l.startsWith("-")).map((l) => l.slice(1)).join("\n");
  const d = T(plus) - T(minus);
  net += d;
  console.log((names[i] ?? "hunk " + (i + 1)).padEnd(20), "+" + T(plus), "-" + T(minus), "=", (d > 0 ? "+" : "") + d);
});
console.log("net:", net);
