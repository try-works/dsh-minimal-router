
import { readFileSync } from "node:fs";
import o200k from "gpt-tokenizer/encoding/o200k_base";
const md = readFileSync("agents.orig.md", "utf8");
const T = (s) => o200k.encode(s).length;
const slice = (a, b) => { const i = md.indexOf(a); const j = b ? md.indexOf(b) : md.length; return md.slice(i, j).trim(); };
const prose = {
  plugins: slice("## Knowledge plugins to use", "## UI entry points"),
  stack: slice("## Stack", "## Packages"),
  packages: slice("## Packages", "## Knowledge plugins"),
  readorder: slice("Read, in order:", "## Stack"),
};

// identical content, only the shape/syntax differs
const val = {
  packages: {
    "packages/domain/": "Policy aggregate/commands/events/rejections, story projection, ceiling function, ledger schema, oMLX client",
    "packages/ui/": "Effect UI Story UX, then Models/Routing/Activity/Settings",
    "packages/plugin/": "cordis host (pre-step model selection, tools, policy API, ledger writer, oMLX polling) and DSH slot client",
    "packages/deploy/": "optional Alchemy stack",
  },
  readorder: [
    ["README.md", "short orientation"],
    ["docs/STORY-UX.md", "the sentence, fragments, editing states, agent contract, tests"],
    ["docs/ARCHITECTURE.md", "stack table, packages, policy flow, agent surface, risks, milestones"],
    ["docs/VENDORING.md", "pinned artifacts, commands, caveats"],
    ["docs/DSH-UI.md", "the page inside DSH: sidebar entry, main page, settings section, slot contract and interaction rules"],
    [".agents/skills/architecture-blueprint/SKILL.md", "how to maintain the architecture blueprint in Paper (never in Markdown)"],
    ["docs/WORKFLOW.md", "the approved Paper-core run workflow: task gates, seven stages, R1-R8 run pages, review/repair loops, UI/architecture sync"],
    ["docs/AGENT-BRIDGE.md", "how DSH subagents and shared tasks appear on R8"],
  ],
};

const out = [];

// packages: prose vs table(parity) vs json(parity) vs json-short-keys
const pTable = ["| Package | Contents |", "|---|---|"].concat(Object.entries(val.packages).map(([k, v]) => "| " + k + " | " + v + " |")).join("\n");
out.push({ section: "packages", prose: T(prose.packages), table: T(pTable), json: T(JSON.stringify(val.packages)) });

// readorder
const roInline = val.readorder.map(([k, v]) => k + " (" + v + ")").join(" · ");
const roTable = ["| Read | For |", "|---|---|"].concat(val.readorder.map(([k, v]) => "| " + k + " | " + v + " |")).join("\n");
const roJson = JSON.stringify(val.readorder);
out.push({ section: "readorder", prose: T(prose.readorder), inline: T(roInline), table: T(roTable), json: T(roJson) });

// plugins: prose vs table(parity) vs json(parity)
const plugins = [
  { id: "dsh-alchemy-domain", use: "policy domain, commands/events, Story tests, hosting", start: "alchemy-domain-overview", then: "modeling for the Policy aggregate; testing for given/when/then" },
  { id: "dsh-effect-ui", use: "the UI", start: "effect-ui-overview or effect-ui-handbook", then: "effect-ui-story-scene is P1 and required; effect-ui-kit has all 48 kit modules" },
  { id: "dsh-ui-sdk", use: "chips/editors and agent-ready controls", start: "ui-sdk-overview", then: "ui-sdk-components has all 55 components; ui-sdk-agents covers agent key/permissions" },
  { id: "dsh-effect-ts", use: "runtime, services, Schema, errors, observability, platform", start: "effect-ts", then: "effect-api for exact signatures; effect-observability is P1 required" },
];
const intro = "Installed in DSH, loaded through the skill catalog. Do not read whole reference trees: load the overview, then one task skill, then only the referenced pages.";
const plTable = ["| Plugin | Use for | Start | Then |", "|---|---|---|---|"].concat(plugins.map(p => "| " + p.id + " | " + p.use + " | " + p.start + " | " + p.then + " |")).join("\n");
const plJson = JSON.stringify(plugins);
out.push({ section: "plugins", prose: T(prose.plugins), table: T(plTable + "\n\n" + intro), json: T(plJson + "\n" + intro) });

// stack: prose vs reflowed-same-content vs deduped (versions omitted, VENDOR.json is the record)
const stackFacts = "alchemy 2.0.0-beta.87 is an npm peer, not vendored. oMLX 0.8.3 admin API is the telemetry source. DSH client is React 18; Effect UI mounts into a DOM container; UI SDK is used as web components via Html.customElement.";
const cmds = "Commands: pnpm install · pnpm vendor (fetch/extract missing or mismatched artifacts) · pnpm vendor:verify (SHA-256 check) · pnpm smoke (import smoke test for the vendored stack).";
const versions = "effect 4.1.6 · @effect/ui, @effect/ui-kit, @effect/ui-devtools (snapshot fb618d4) · @alchemy.run/domain 2.0.0-beta.87 · @ui-sdk/core, @ui-sdk/web 0.1.0-beta.17";
const reflow = "Vendored under vendor/ with SHA-256 pins and a reproducible script: " + versions + ". " + stackFacts + " " + cmds;
const dedupe = "Vendored under vendor/ with SHA-256 pins; vendor/VENDOR.json is the record (regenerate: pnpm vendor, verify: pnpm vendor:verify). Current pins: " + versions + ". " + stackFacts + " " + cmds;
const dedupe2 = "Vendored under vendor/ with SHA-256 pins; vendor/VENDOR.json is the record (regenerate: pnpm vendor, verify: pnpm vendor:verify). " + stackFacts + " " + cmds;
out.push({ section: "stack", prose: T(prose.stack), reflow: T(reflow), dedupe: T(dedupe), "dedupe-noversions": T(dedupe2) });

console.table(out);
