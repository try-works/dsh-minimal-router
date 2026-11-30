
import o from "gpt-tokenizer/encoding/o200k_base";
const T = (s) => o.encode(s).length;
const rows = [];

// Same facts, five renderings, no headings or lead-ins in any variant.
const packages = {
  "packages/domain/": "Policy aggregate/commands/events/rejections, story projection, ceiling function, ledger schema, oMLX client",
  "packages/ui/": "Effect UI Story UX, then Models/Routing/Activity/Settings",
  "packages/plugin/": "cordis host (pre-step model selection, tools, policy API, ledger writer, oMLX polling) and DSH slot client",
  "packages/deploy/": "optional Alchemy stack",
};
const origPackages = [
  "packages/domain/   Policy aggregate/commands/events/rejections, story projection,",
  "                   ceiling function, ledger schema, oMLX client",
  "packages/ui/       Effect UI Story UX, then Models/Routing/Activity/Settings",
  "packages/plugin/   cordis host (pre-step model selection, tools, policy API, ledger",
  "                   writer, oMLX polling) and DSH slot client",
  "packages/deploy/   optional Alchemy stack",
].join("\n");
rows.push({
  content: "packages (4 x 1 field)",
  "orig prose": T(origPackages),
  "bullets": T(Object.entries(packages).map(([k, v]) => "- " + k + " — " + v).join("\n")),
  "table": T(["| Package | Contents |", "|---|---|"].concat(Object.entries(packages).map(([k, v]) => "| " + k + " | " + v + " |")).join("\n")),
  "colon list": T(Object.entries(packages).map(([k, v]) => k + ": " + v).join("\n")),
  "json": T(JSON.stringify(packages)),
});

const readorder = [
  ["README.md", "short orientation"],
  ["docs/STORY-UX.md", "the sentence, fragments, editing states, agent contract, tests"],
  ["docs/ARCHITECTURE.md", "stack table, packages, policy flow, agent surface, risks, milestones"],
  ["docs/VENDORING.md", "pinned artifacts, commands, caveats"],
  ["docs/DSH-UI.md", "the page inside DSH: sidebar entry, main page, settings section, slot contract and interaction rules"],
  [".agents/skills/architecture-blueprint/SKILL.md", "how to maintain the architecture blueprint in Paper (never in Markdown)"],
  ["docs/WORKFLOW.md", "the approved Paper-core run workflow: task gates, seven stages, R1-R8 run pages, review/repair loops, UI/architecture sync"],
  ["docs/AGENT-BRIDGE.md", "how DSH subagents and shared tasks appear on R8"],
];
rows.push({
  content: "read order (8 x 1 field)",
  "orig prose": T(readorder.map(([k, v], i) => (i + 1) + ". " + k + " — " + v + ".").join("\n")),
  "bullets": T(readorder.map(([k, v]) => "- " + k + " — " + v).join("\n")),
  "table": T(["| Read | For |", "|---|---|"].concat(readorder.map(([k, v]) => "| " + k + " | " + v + " |")).join("\n")),
  "colon list": T(readorder.map(([k, v]) => k + ": " + v).join("\n")),
  "json": T(JSON.stringify(readorder)),
});

const plugins = [
  ["dsh-alchemy-domain", "policy domain, commands/events, Story tests, hosting", "alchemy-domain-overview", "modeling for the Policy aggregate; testing for given/when/then"],
  ["dsh-effect-ui", "the UI", "effect-ui-overview or effect-ui-handbook", "effect-ui-story-scene is P1 and required; effect-ui-kit has all 48 kit modules"],
  ["dsh-ui-sdk", "chips/editors and agent-ready controls", "ui-sdk-overview", "ui-sdk-components has all 55 components; ui-sdk-agents covers agent key/permissions"],
  ["dsh-effect-ts", "runtime, services, Schema, errors, observability, platform", "effect-ts", "effect-api for exact signatures; effect-observability is P1 required"],
];
const plugJson = plugins.map(([plugin, use, start, then]) => ({ plugin, "use_for": use, start, then }));
const blockOf = (p) => "- " + p[0] + " — " + p[1] + ". Start " + p[2] + "; " + p[3] + ".";
rows.push({
  content: "plugins (4 x 4 fields)",
  "orig prose": T(plugins.map(blockOf).join("\n")),
  "bullets": T(plugins.map(blockOf).join("\n")),
  "table": T(["| Plugin | Use for | Start | Then |", "|---|---|---|---|"].concat(plugins.map((p) => "| " + p.join(" | ") + " |")).join("\n")),
  "colon list": T(plugins.map((p) => p[0] + ": " + p[1] + " | start " + p[2] + " | " + p[3]).join("\n")),
  "json": T(JSON.stringify(plugJson)),
});

console.table(rows);
for (const r of rows) {
  const shapes = Object.entries(r).slice(1);
  const best = shapes.sort((a, b) => a[1] - b[1])[0];
  console.log(r.content, "-> best:", best[0], best[1], "| json rank:", shapes.findIndex(([k]) => k === "json") + 1);
}
