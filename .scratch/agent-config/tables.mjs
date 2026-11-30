
import { readFileSync, writeFileSync } from "node:fs";
import o from "gpt-tokenizer/encoding/o200k_base";
const T = (s) => o.encode(s).length;
let md = readFileSync("agents.tight.md", "utf8");
const base = T(md);
const steps = [];
const apply = (label, from, to, regex) => {
  const before = T(md);
  if (regex) { if (!regex.test(md)) { console.log("MISS", label); return; } md = md.replace(regex, to); }
  else { if (!md.includes(from)) { console.log("MISS", label); return; } md = md.replace(from, to); }
  steps.push({ step: label, delta: T(md) - before, total: T(md) });
};

// 1. read order -> 2-col table (lookup set, 8 rows)
apply("read order: inline -> table", null,
"Read in order:\n\n|Read|For|\n|-|-|\n|README.md|short orientation|\n|docs/STORY-UX.md|the sentence, fragments, editing states, agent contract, tests|\n|docs/ARCHITECTURE.md|stack table, packages, policy flow, agent surface, risks, milestones|\n|docs/VENDORING.md|pinned artifacts, commands, caveats|\n|docs/DSH-UI.md|the page inside DSH: sidebar entry, main page, settings section, slot contract and interaction rules|\n|.agents/skills/architecture-blueprint/SKILL.md|how to maintain the architecture blueprint in Paper (never in Markdown)|\n|docs/WORKFLOW.md|the approved Paper-core run workflow: task gates, seven stages, R1-R8 run pages, review/repair loops, UI/architecture sync|\n|docs/AGENT-BRIDGE.md|how subagents and shared tasks appear on R8|",
/^Read in order:.*$/m);

// 2. packages -> table
apply("packages: bullets -> table", null,
"|Package|Contents|\n|-|-|\n|packages/domain/|Policy aggregate, commands, events, rejections, story projection, ceiling function, ledger schema, oMLX client|\n|packages/ui/|Effect UI Story UX, then Models/Routing/Activity/Settings|\n|packages/plugin/|cordis host (pre-step model selection, tools, policy API, ledger writer, oMLX polling) and DSH slot client|\n|packages/deploy/|optional Alchemy stack|",
/- packages\/domain\/ \u2014 Policy aggregate[\s\S]*?- packages\/deploy\/ \u2014 optional Alchemy stack\./);

// 3. plugins -> 3-col table
apply("plugins: bullets -> table", null,
"|Plugin|For|Start \u2192 then|\n|-|-|-|\n|dsh-alchemy-domain|policy domain, commands/events, Story tests, hosting|alchemy-domain-overview; modeling = Policy aggregate, testing = given/when/then|\n|dsh-effect-ui|the UI|effect-ui-overview or effect-ui-handbook; effect-ui-story-scene (P1), effect-ui-kit (48 modules)|\n|dsh-ui-sdk|chips/editors, agent-ready controls|ui-sdk-overview; ui-sdk-components (55), ui-sdk-agents (agent key/permissions)|\n|dsh-effect-ts|runtime, services, Schema, errors, observability, platform|effect-ts; effect-api (signatures), effect-observability (P1)|",
/- dsh-alchemy-domain \u2014 policy domain[\s\S]*?effect-observability is P1 required\./);

// 4. gates -> table
apply("gates: paragraph -> table", null,
"|Gate|Needs|\n|-|-|\n|T5 intent|\u2014|\n|Ready|run page from p-A-0, acceptance, template, links, card on T1|\n|In progress|owner, analysis, baseline|\n|Review|S1, S2A, S2B, S3\u2013S6, brief, reviewer \u2260 author|\n|Done|S7, approved review, sync verified, closeout, R8 reconciled|\n\nBlocked is a tag. S1/S2A/S2B/S3\u2013S7 are scaffolded, filled continuously and never empty at Done.",
/^Gates: T5 intent.*$/m);

// 5. pay for them: drop the version list that duplicates vendor/VENDOR.json
apply("stack: pins -> pointer (pays for the tables)", null,
"Vendored under vendor/ with SHA-256 pins and a reproducible script; vendor/VENDOR.json holds the pinned versions.",
/Vendored under vendor\/ with SHA-256 pins and a reproducible script: effect 4\.1\.6[^.]*\./);

writeFileSync("agents.tables.md", md);
console.table(steps);
console.log("tight", base, "-> tables", T(md), "(" + (((T(md) - 4096) / 4096) * 100).toFixed(1) + "% vs original 4096)");
