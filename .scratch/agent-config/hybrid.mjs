
import { readFileSync, writeFileSync } from "node:fs";
import o200k from "gpt-tokenizer/encoding/o200k_base";
const T = (s) => o200k.encode(s).length;
let md = readFileSync("agents.tight.md", "utf8");
const base = T(md);
const steps = [];
const apply = (label, from, to) => {
  if (!md.includes(from)) { console.log("MISS:", label); return; }
  md = md.replace(from, to);
  steps.push({ step: label, tokens: T(md), delta: T(md) - base });
};

// 1. packages -> definition table
apply("packages: bullets -> table",
"- packages/domain/ — Policy aggregate, commands, events, rejections, story projection, ceiling function, ledger schema, oMLX client.\n- packages/ui/ — Effect UI Story UX, then Models/Routing/Activity/Settings.\n- packages/plugin/ — cordis host (pre-step model selection, tools, policy API, ledger writer, oMLX polling) and DSH slot client.\n- packages/deploy/ — optional Alchemy stack.",
"| Package | Contents |\n|---|---|\n| packages/domain/ | Policy aggregate, commands, events, rejections, story projection, ceiling function, ledger schema, oMLX client |\n| packages/ui/ | Effect UI Story UX, then Models/Routing/Activity/Settings |\n| packages/plugin/ | cordis host (pre-step model selection, tools, policy API, ledger writer, oMLX polling) and DSH slot client |\n| packages/deploy/ | optional Alchemy stack |");

// 2. knowledge plugins -> table
apply("plugins: bullets -> table",
"- dsh-alchemy-domain — policy domain, commands/events, Story tests, hosting. Start alchemy-domain-overview; modeling for the Policy aggregate, testing for given/when/then.\n- dsh-effect-ui — the UI. Start effect-ui-overview or effect-ui-handbook; effect-ui-story-scene is P1 and required; effect-ui-kit has all 48 kit modules.\n- dsh-ui-sdk — chips/editors and agent-ready controls. Start ui-sdk-overview; ui-sdk-components has all 55 components; ui-sdk-agents covers agent key/permissions.\n- dsh-effect-ts — runtime, services, Schema, errors, observability, platform. Start effect-ts; effect-api for exact signatures; effect-observability is P1 required.",
"| Plugin | Use for | Start | Then |\n|---|---|---|---|\n| dsh-alchemy-domain | policy domain, commands/events, Story tests, hosting | alchemy-domain-overview | modeling for the Policy aggregate; testing for given/when/then |\n| dsh-effect-ui | the UI | effect-ui-overview or effect-ui-handbook | effect-ui-story-scene is P1 and required; effect-ui-kit has all 48 kit modules |\n| dsh-ui-sdk | chips/editors and agent-ready controls | ui-sdk-overview | ui-sdk-components has all 55 components; ui-sdk-agents covers agent key/permissions |\n| dsh-effect-ts | runtime, services, Schema, errors, observability, platform | effect-ts | effect-api for exact signatures; effect-observability is P1 required |");

// 3. gates -> table
apply("gates: paragraph -> table",
"Gates: T5 intent → Ready (run page from p-A-0, acceptance, template, links, card on T1) → In progress (owner, analysis, baseline) → Review (S1, S2A, S2B, S3–S6, brief, reviewer ≠ author) → Done (S7, approved review, sync verified, closeout, R8 reconciled). Blocked is a tag. S1/S2A/S2B/S3–S7 are scaffolded, filled continuously and never empty at Done.",
"| Gate | Needs |\n|---|---|\n| T5 intent | — |\n| Ready | run page from p-A-0, acceptance, template, links, card on T1 |\n| In progress | owner, analysis, baseline |\n| Review | S1, S2A, S2B, S3–S6, brief, reviewer ≠ author |\n| Done | S7, approved review, sync verified, closeout, R8 reconciled |\n\nBlocked is a tag. S1/S2A/S2B/S3–S7 are scaffolded, filled continuously and never empty at Done.");

// 4. stack pins -> pointer to vendor/VENDOR.json
apply("stack: pinned versions -> pointer",
"Vendored under vendor/ with SHA-256 pins and a reproducible script: effect 4.1.6 · @effect/ui, @effect/ui-kit, @effect/ui-devtools (snapshot fb618d4) · @alchemy.run/domain 2.0.0-beta.87 · @ui-sdk/core, @ui-sdk/web 0.1.0-beta.17.",
"Vendored under vendor/ with SHA-256 pins and a reproducible script; vendor/VENDOR.json holds the pinned versions.");

// 5. drop P0 restatements already stated
apply("p0: drop restated rules",
"P0 corrections in force: gate 3 is Definition of Reviewable (not Done); an intent without a run page stays on T5; a T1 card is invalid without its run page; T-002 is In progress with Run 01 (01-m0-mount-spike); DoR/DoD waivers must be written.",
"P0 in force: gate 3 is Definition of Reviewable (not Done); T-002 is In progress with Run 01 (01-m0-mount-spike); DoR/DoD waivers must be written.");

writeFileSync("agents.hybrid.md", md);
const final = T(md);
console.table(steps);
console.log("original", 4096, "-> tight", base, "-> hybrid", final, "(" + (((final - 4096) / 4096) * 100).toFixed(1) + "% vs original)");
