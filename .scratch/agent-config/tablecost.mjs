
import o from "gpt-tokenizer/encoding/o200k_base";
const T = (s) => o.encode(s).length;

// cost of table syntax itself: header + per-row, padded vs minimal
const records = [
  ["README.md", "short orientation"],
  ["docs/STORY-UX.md", "the sentence, fragments, editing states, agent contract, tests"],
  ["docs/ARCHITECTURE.md", "stack table, packages, policy flow, agent surface, risks, milestones"],
  ["docs/VENDORING.md", "pinned artifacts, commands, caveats"],
  ["docs/DSH-UI.md", "the page inside DSH: sidebar entry, main page, settings section, slot contract and interaction rules"],
  [".agents/skills/architecture-blueprint/SKILL.md", "how to maintain the architecture blueprint in Paper (never in Markdown)"],
  ["docs/WORKFLOW.md", "the approved Paper-core run workflow: task gates, seven stages, R1-R8 run pages, review/repair loops, UI/architecture sync"],
  ["docs/AGENT-BRIDGE.md", "how DSH subagents and shared tasks appear on R8"],
];
const pad = (s, n) => s + " ".repeat(Math.max(0, n - s.length));
const w0 = Math.max(...records.map((r) => r[0].length)), w1 = Math.max(...records.map((r) => r[1].length));

const minimal = ["|Read|For|", "|-|-|"].concat(records.map(([a, b]) => "|" + a + "|" + b + "|")).join("\n");
const padded = ["| Read | For |", "|" + "-".repeat(w0 + 2) + "|" + "-".repeat(w1 + 2) + "|"].concat(records.map(([a, b]) => "| " + pad(a, w0) + " | " + b + " |")).join("\n");
const colon = records.map(([a, b]) => a + ": " + b).join("\n");

console.log("colon list      ", T(colon));
console.log("table minimal   ", T(minimal), "per-row overhead:", ((T(minimal) - T(colon)) / records.length).toFixed(2));
console.log("table padded    ", T(padded), "padding cost:", T(padded) - T(minimal));

// width cost: long cells force wrap
console.log("max cell width  ", w1, "chars (>=100 wraps in most viewers)");
