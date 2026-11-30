
import { readFileSync } from "node:fs";
import o200k from "gpt-tokenizer/encoding/o200k_base";

const md = readFileSync("agents.orig.md", "utf8");
const T = (s) => o200k.encode(s).length;
const slice = (a, b) => { const i = md.indexOf(a); const j = b ? md.indexOf(b) : md.length; return md.slice(i, j).trim(); };

const prose = {
  gates: slice("- **Gates:**", "- **Stages:**"),
  stages: slice("- **Stages:**", "- **Review:**"),
  plugins: slice("## Knowledge plugins to use", "## UI entry points"),
  stack: slice("## Stack", "## Packages"),
  packages: slice("## Packages", "## Knowledge plugins"),
  ui: slice("## UI entry points", "## Current milestone"),
  milestone: slice("## Current milestone", "## Task board"),
  readorder: slice("Read, in order:", "## Stack"),
};

const variants = {
  gates: {
    prose: prose.gates,
    table: [
      "| Gate | Needs |", "|---|---|",
      "| T5 intent | — |",
      "| Ready | run page from p-A-0, acceptance, template, links, card on T1 |",
      "| In progress | owner, analysis, baseline |",
      "| Review | S1, S2A, S2B, S3-S6, brief, reviewer != author |",
      "| Done | S7, approved review, sync verified, closeout, R8 reconciled |",
      "", "Blocked is a tag. S1/S2A/S2B/S3-S7 are scaffolded, filled continuously, never empty at Done. A T1 card without a run page or link is invalid.",
    ].join("\n"),
    json: JSON.stringify({
      gates: [
        { gate: "t5_intent", needs: [] },
        { gate: "ready", needs: ["run page from p-A-0", "acceptance", "template", "links", "card on T1"] },
        { gate: "in_progress", needs: ["owner", "analysis", "baseline"] },
        { gate: "review", needs: ["S1", "S2A", "S2B", "S3-S6", "brief", "reviewer != author"] },
        { gate: "done", needs: ["S7", "approved review", "sync verified", "closeout", "R8 reconciled"] },
      ],
      blocked: "tag",
      scaffolded: ["S1", "S2A", "S2B", "S3-S7"],
      never_empty_at: "Done",
      invalid: "T1 card without run page or link",
    }),
  },
  stages: {
    prose: prose.stages,
    inline: "S1 requirements/acceptance · S2A analysis (R1a) · S2B plan (R1b) · S3 implementation · S4 evidence/sync · S5 summary/decisions · S6 verification · S7 review/closeout. Story + Scene tests always required, even for a small UI slice.",
    table: [
      "| Stage | Artifact |", "|---|---|",
      "| S1 | requirements/acceptance |", "| S2A | analysis (R1a) |", "| S2B | plan (R1b) |",
      "| S3 | implementation |", "| S4 | evidence/sync |", "| S5 | summary/decisions |",
      "| S6 | verification |", "| S7 | review/closeout |",
      "", "Story + Scene tests always required, even for a small UI slice.",
    ].join("\n"),
    json: JSON.stringify({ stages: { s1: "requirements/acceptance", s2a: "analysis (R1a)", s2b: "plan (R1b)", s3: "implementation", s4: "evidence/sync", s5: "summary/decisions", s6: "verification", s7: "review/closeout" }, always_required: "Story + Scene tests" }),
  },
  plugins: {
    prose: prose.plugins,
    table: [
      "| Plugin | For | Start | Then |", "|---|---|---|---|",
      "| dsh-alchemy-domain | policy domain, commands/events, Story tests, hosting | alchemy-domain-overview | modeling -> Policy aggregate; testing -> given/when/then |",
      "| dsh-effect-ui | the UI | effect-ui-overview or effect-ui-handbook | effect-ui-story-scene (P1 required); effect-ui-kit (48 modules) |",
      "| dsh-ui-sdk | chips/editors, agent-ready controls | ui-sdk-overview | ui-sdk-components (55); ui-sdk-agents (agent key/permissions) |",
      "| dsh-effect-ts | runtime, services, Schema, errors, observability, platform | effect-ts | effect-api (signatures); effect-observability (P1 required) |",
      "", "Installed in DSH, loaded through the skill catalog. One task skill at a time; never read whole reference trees.",
    ].join("\n"),
    json: JSON.stringify([
      { plugin: "dsh-alchemy-domain", for: ["policy domain", "commands/events", "Story tests", "hosting"], start: "alchemy-domain-overview", then: { modeling: "Policy aggregate", testing: "given/when/then" } },
      { plugin: "dsh-effect-ui", for: "the UI", start: ["effect-ui-overview", "effect-ui-handbook"], then: { "effect-ui-story-scene": "P1 required", "effect-ui-kit": "48 modules" } },
      { plugin: "dsh-ui-sdk", for: "chips/editors, agent-ready controls", start: "ui-sdk-overview", then: { "ui-sdk-components": "55", "ui-sdk-agents": "agent key/permissions" } },
      { plugin: "dsh-effect-ts", for: "runtime, services, Schema, errors, observability, platform", start: "effect-ts", then: { "effect-api": "signatures", "effect-observability": "P1 required" } },
    ]),
  },
  stack: {
    prose: prose.stack,
    reference: "Vendored under vendor/ with SHA-256 pins; vendor/VENDOR.json is the record (regenerate: pnpm vendor, verify: pnpm vendor:verify). effect 4.1.6 · @effect/ui, @effect/ui-kit, @effect/ui-devtools fb618d4 · @alchemy.run/domain 2.0.0-beta.87 · @ui-sdk/core, @ui-sdk/web 0.1.0-beta.17. alchemy 2.0.0-beta.87 is an npm peer, not vendored. Telemetry: oMLX 0.8.3 admin API. DSH client React 18; Effect UI mounts into a DOM container; UI SDK is web components via Html.customElement. Commands: pnpm install, pnpm vendor, pnpm vendor:verify, pnpm smoke.",
  },
  packages: {
    prose: prose.packages,
    table: [
      "| Package | Contents |", "|---|---|",
      "| packages/domain/ | Policy aggregate/commands/events/rejections, story projection, ceiling function, ledger schema, oMLX client |",
      "| packages/ui/ | Effect UI Story UX, then Models/Routing/Activity/Settings |",
      "| packages/plugin/ | cordis host (pre-step model selection, tools, policy API, ledger writer, oMLX polling), DSH slot client |",
      "| packages/deploy/ | optional Alchemy stack |",
    ].join("\n"),
    json: JSON.stringify({ "packages/domain/": "Policy aggregate/commands/events/rejections, story projection, ceiling function, ledger schema, oMLX client", "packages/ui/": "Story UX then Models/Routing/Activity/Settings", "packages/plugin/": "cordis host + DSH slot client", "packages/deploy/": "optional Alchemy stack" }),
  },
  ui: {
    prose: prose.ui,
    config: "shell: DSH. router contributes: 1 sidebar entry, 1 main page, 1 settings section. tabs: overview, models, routing, activity, engine. engine: tab 5, local engine models/config + adapter kind/endpoint/auth/health, NOT a sidebar entry, NOT its own page, NOT in Router Settings. models: local + remote models. other tabs: no backend field names.",
  },
  milestone: {
    prose: prose.milestone,
    table: [
      "| M | Scope |", "|---|---|",
      "| M0 | mount spike + Story UX slice: policy model, five-statement sentence, one chip editing a command, Story/Scene tests |",
      "| M1 | domain, policy API, ledger, tools |", "| M2 | host routing with real oMLX data |",
      "| M3 | evidence pages |", "| M4 | optional deploy and packaging |",
      "", "P1 now: Story and Scene tests for every Effect UI component; Alchemy Domain Story tests for every policy behavior; observability baseline for every service/command.",
    ].join("\n"),
  },
  readorder: {
    prose: prose.readorder,
    inline: "README.md (orientation) · docs/STORY-UX.md (sentence, fragments, editing states, agent contract, tests) · docs/ARCHITECTURE.md (stack, packages, policy flow, agent surface, risks, milestones) · docs/VENDORING.md (pins, commands, caveats) · docs/DSH-UI.md (DSH page: sidebar entry, main page, settings section, slot contract, interaction rules) · .agents/skills/architecture-blueprint/SKILL.md (blueprint in Paper, never Markdown) · docs/WORKFLOW.md (gates, seven stages, R1-R8, review/repair, UI/architecture sync) · docs/AGENT-BRIDGE.md (subagents and shared tasks on R8).",
    json: JSON.stringify([["README.md", "orientation"], ["docs/STORY-UX.md", "sentence, fragments, editing states, agent contract, tests"], ["docs/ARCHITECTURE.md", "stack, packages, policy flow, agent surface, risks, milestones"], ["docs/VENDORING.md", "pins, commands, caveats"], ["docs/DSH-UI.md", "DSH page: sidebar, main page, settings, slot contract"], [".agents/skills/architecture-blueprint/SKILL.md", "blueprint in Paper, never Markdown"], ["docs/WORKFLOW.md", "gates, stages, R1-R8, review/repair, sync"], ["docs/AGENT-BRIDGE.md", "subagents and shared tasks on R8"]]),
  },
};

const rows = [];
for (const [name, vs] of Object.entries(variants)) {
  const row = { section: name };
  for (const [k, v] of Object.entries(vs)) row[k] = T(v);
  const vals = Object.entries(vs).map(([k, v]) => [k, T(v)]).sort((a, b) => a[1] - b[1]);
  row.best = vals[0][0] + " (" + vals[0][1] + ")";
  rows.push(row);
}
console.table(rows);
