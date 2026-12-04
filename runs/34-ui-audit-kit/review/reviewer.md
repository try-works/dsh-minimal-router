# Run 34 — independent review (rev34)

Reviewer: rev34 (independent of lead; not the author of any phase). Date: 2026-12-04.
Commits reviewed: 95c9115 (P1), 9078184 (P2), 443947f (P3), 7214729 (P4), 9c1f9a1 (P5), against
runs/34-ui-audit-kit/analysis/alignment.md (F-34-01..22) and analysis/kit-usage.md (62 rows).
Method: read the current code (not the phase reports), targeted greps, and three temporary
local mutations (reverted, never committed). No Paper, run.json or code was modified.

## Verdict: **CHANGES REQUESTED**

The engineering is real and the tests are real — every mutation probe failed exactly the test it
should. But the run overstates closure on F-34-01, F-34-15, F-34-17 and F-34-19, and the
closeout artifacts (P5 open-questions, run.json traceability, working tree) are stale. All
requested changes are small and bounded.

## 1 · Finding-by-finding verdicts (code-verified)

| Finding | Verdict | Evidence |
|---|---|---|
| F-34-01 hairlines | **Partial** | Three role tokens exist and every sheet references role names, but the row-divider role is still rendered two ways: evidence rows use --color-line-rule (EvidencePages.ts:57,100,129) while the settings panel's inner row rule uses --color-line-field (SettingsPages.ts:53) and the frame footer hairline too (PageFrame.ts:52). Engine's field border uses the panel role (EvidencePages.ts:163 .router-input border CARD). P1's own plan ("P3 re-points ROWBAR to line-rule") never landed; P5 §10.4 acknowledges it. |
| F-34-02 micro-labels | Closed | One D4 recipe (text-caps/leading-caps/tracking-caps + meta) on record head, role cells, applied/deferred (EvidencePages.ts:66,68,91-92,123,127,149), settings eyebrow (SettingsPages.ts:49), state tone (StateComponent.ts). |
| F-34-03 chips | Partial | Chips are role-distinct and consistent in value (all edges #DFDFDD today; the audit's chip mismatch Overview-vs-Activity is gone), but there is still no single chip primitive with size variants — filter chip, export, segment chip, settings chip and notice tag are five box recipes, and the pressed/on fill (ink bg + bg text) is duplicated (EvidencePages.ts:124 vs :117). Acceptable only if the p-1A-0 board defines these as separate roles. |
| F-34-04 tracking | Closed | letter-spacing is token-only (hygiene.test.ts:272), the sentence and its children declare their own tracking (Overview.ts:31,33,36,43; hygiene.test.ts:281). |
| F-34-05 line-heights | Closed | No 150%/normal/"1" survives (grep clean); recipes declare control line-height (tokens.ts:155). Minor: .router-input renders 12px with leading-label 18 (T6 pair is 12/16) — a declared, deliberate-looking control box, not the audit's defect. |
| F-34-06 hover | Closed | One [data-control] hover + class fallback (tokens.ts:137,154); hygiene.test.ts:225/239 pin per-class hover + pressed protection; transitions are now live (EvidencePages.ts:123,127,149). |
| F-34-07 focus | Closed | tokens.ts:136 focus recipe + class list :153; data-control spread onto controls (EvidencePages.ts:405,673,1035). |
| F-34-08 duplicates | Closed | hygiene.test.ts:250 parses every sheet for duplicate selectors/at-rule heads; .router-table is one rule (EvidencePages.ts:54). |
| F-34-09 frame bypass | Closed | SettingsPages renders PageFrame with the actions footer (SettingsPages.ts:793-817); frameFor()/footer-text gone from the shell (grep); OneFrame.test.ts guards. |
| F-34-10 injection | Closed | injectRouterSheet idempotent (tokens.ts:165-174); 8 sheets = 8 tags (hygiene.test.ts:151); no view renders <style>; recipes injected at exactly one site (RouterPage.ts:7). Mutation-verified (§4). |
| F-34-11 decision title | Closed in code | EvidencePages.ts:88 is var(--font-prose) — changed in P5 (git log -L 88). The P5 report §10.0 still claims --font-ui: report stale, code correct. |
| F-34-12 error role | Closed | Exactly one .router-field-error declaration (recipes; States.test.ts:66 pins count=1), used on Overview (Overview.ts:586,599), Settings rows with aria wiring, and Engine (EvidencePages.ts:1504). |
| F-34-13 states | Closed | StateComponent.ts is the only state grammar; EvidenceStatus renders it (EvidencePages.ts:396-412); Models bare catalog and Activity filtered-out use density inline (:640,:1146-1153 with a real ClearedActivityFilters, :1056); retired selector families absent; no font-weight 600 anywhere (grep + States.test.ts:88). |
| F-34-14 unused tokens | Partial | Radius/type families are guard-bound (tokens.test.ts:371,307,318) and radius-modal is gone, but --container-measure, --container-row, --container-text-max and all --breakpoint-* are declared with zero var() references while the values they name are hard-coded literals (PageFrame.ts:28,34,39; EvidencePages.ts:55 etc.). "Delete or bind" became a per-family allowlist (tokens.test.ts:466). |
| F-34-15 inline styles | Partial | The seven pages are class-driven except EvidencePages.ts:858,898 — two attr("style") literals on native progress/meter. The guard only scans ".style(" (hygiene.test.ts:309-347), so it misses attr("style", ...); P5's "EvidencePages keeps zero" (report line 212) is false. The DSH Settings section (~19 inline styles, index.ts) is openly out of scope (P5 §10.1). |
| F-34-16 select grammar | Closed | Kit Select on Overview (Overview.ts:351) and every settings choice (SettingsPages.ts:579); no h.select/h.option anywhere; ui-select gone. |
| F-34-17 kit adoption | Partial | Kit is genuinely in use (Select, Switch, NumberField, Slider, Field, Input, ListNavigation, Meter). Still hand-built where the kit ships one: Button (rows 16,30,46,54,55,60,61 — e.g. Overview.ts:605, EvidencePages.ts:405/1482-1492, SettingsPages.ts:801-814), Checkbox (SettingsPages.ts:759), Progress (EvidencePages.ts:858), Meter on Routing (:898), Separator (kit module unused), Toggle/ToggleGroup (filter chip aria-pressed, EvidencePages.ts:1035 — defensible ARIA, but still the audit row). The plan's P2 scope (Switch→Select→NumberField→Slider→Popover→ListNavigation→Field/Input→Toolbar) was met — except Toolbar is only a role="toolbar" div (StateComponent) — but that scope left ~13 of the 32 SHOULD-USE-KIT rows unadopted, and the P1/P2 reports' "the kit is adopted on every page" overstates this. |
| F-34-18 control heights | Partial | Heights converged onto the ladder values, but the evidence sheet hard-codes them: 24px (EvidencePages.ts:123,127,149), 38px (:163), 44px (:55,57,128,129), plus 26/52px (:115,:100); only Settings/state/footer/subset consume var(--container-control-*) (SettingsPages.ts:91,114,212,256; StateComponent.ts:72; PageFrame.ts:63). tokens.test guards only font/radius/tracking literals, not heights. |
| F-34-19 surfaces | **Open** | The audit asked for one panel component with raised/flush variants. Current code still carries the four recipes the finding listed: .router-card (bg, radius-card; EvidencePages.ts:153), .router-detail (:72) and .router-record (:141) (surface, no radius), .router-notice (:184; surface, radius-chip, field-role border). P2's claim to close F-34-19 was about the editor popover — the wrong finding. |
| F-34-20 gap | Closed | display:contents carrier puts blocks in the frame's flex flow (SettingsPages.ts:47 + P3 frame gap 28/20). |
| F-34-21 header height | Closed | --shell-header token (tokens.ts:115); frame flex 1 0 auto + min-height 0 (PageFrame.ts:32-33); shell column owns the fold (ShellCss.ts:21-26); no page subtracts (OneFrame.test.ts; no 100vh left). |
| F-34-22 openers | Closed (by DEC-34-07) | No header block anywhere; Overview's LIVE/STALE line gone (grep); OneFrame pins "no opener" + "first content unit". |

## 2 · Kit adoption, honestly

Not "every hand-built control where the kit ships one" — the honest statement is: the planned
subset is adopted; Button, Checkbox, Progress, Routing's Meter, Separator and Toggle remain
hand-built (kit-usage rows listed above). No raw h.select/h.option/type=number/type=range/
aria-pressed-switch survives (guards SettingsPages.test.ts:524-533 + repo greps). The React-shell
boundary is respected: every @effect/ui-kit import lives in packages/ui (EvidencePages.ts:2,
Overview.ts:4, SettingsPages.ts:2); the shell stays React + @ui-sdk/web; the editor event plumbing
is deleted and pinned (shell-gutter.test.ts:42-43). Dead code found: see findings 2 and 8.

## 3 · Design system as the single source

tokens.ts holds exactly 69 canonical declarations, zero aliases (tokens.test.ts:420 asserts the
alias list is empty; grep finds no retired-name references in sources). No hex/rgb outside
tokens.ts and the one documented shell shadow (ShellCss.ts:65); no font-weight 600; exactly one
style tag per sheet, mutation-proven; no duplicate selector/at-rule, test-enforced; one state
component with a single owner (States.test.ts:41). The gaps are the literal sizes the tokens name
(finding 6) and the border-role mapping (finding 4).

## 4 · Tests are real (mutation probes)

All three run, all three fail for exactly the right reason on a temporary mutation, all reverted
(git status clean for the touched files; files green again afterwards):

1. **Convergence** (settings-save.test.ts:27): serializing the Overview rev differently in
   roleSettingsSaveRequest → ✖ "the payload bytes are identical" (and the Assistants-chip twin).
2. **Scene** (SettingsPages.scene.test.ts:366): adding aria-pressed to the kit switch → only that
   test fails, with "no aria-pressed".
3. **Injection count** (hygiene.test.ts:151): disabling the existing-sheet guard → only the
   one-tag test fails.

Gates: both typechecks exit 0. Full suite: 724 tests / 717 pass / 5 fail / 2 skipped — the five
failures are scripts/model-config.test.mjs reading the live external cordis.patch.yml ("tensorfold
provider missing"); that file was untouched by all five run-34 commits. Report claims match.

## 5 · Numbered findings

1. **(M) F-34-19 open — four surface grammars remain.** EvidencePages.ts:72,141,153,184. Either build the raised/flush panel variant (one recipe, two backgrounds/radii) or record an explicit decision + DEC entry that the four surfaces are distinct roles, and correct P2's closure claim.
2. **(M) F-34-17 — remaining kit rows.** Adopt kit Checkbox (SettingsPages.ts:759), kit Progress + Meter (EvidencePages.ts:858,898) — which also kills their inline styles and the dead SDK imports — and decide Button/Separator: adopt, or write the deliberate scope cut into run.json (kit-usage suggested the cut was possible; today the reports say "adopted", which overstates). Toggle on the filter chip may stay as a documented decision.
3. **(M) Dead SDK imports.** index.ts:3-6 still imports @ui-sdk/web/segmented-control, /pagination, /meter, /progress; none of the four elements is rendered anywhere. kit-usage.md and the P2 plan both list removal; not done.
4. **(M) F-34-15 guard hole + false claim.** EvidencePages.ts:858,898 use attr("style", ...); hygiene.test.ts inlineStyleKeys (309-347) scans only ".style(". Make those two elements classes (they become kit Progress/Meter parts under finding 2) and extend inlineStyleKeys to catch attr("style", ...); fix the P5 "keeps zero" sentence.
5. **(M) F-34-01 role mapping unfinished.** SettingsPages.ts:53 (row rule), PageFrame.ts:52 (footer hairline) and EvidencePages.ts:163 (.router-input border) use the wrong hairline role; re-point the row/footer rules to --color-line-rule and the field border to --color-line-field (values identical today; roles diverge the moment a value moves), then close P1's open item.
6. **(L) F-34-18 / F-34-14 — literals where tokens name the value.** EvidencePages.ts:55,57,100,115,123,127,129,149,163 (24/38/44/26/52px) and PageFrame.ts:28,34,39 (28/32/1180) hard-code what --container-control-*, --container-row, --container-measure and --spacing-* declare; bind them or delete the tokens. (Media queries may keep literals — CSS cannot read vars — but max-width/padding/gap/height can.)
7. **(L) Report accuracy.** P5 §10.0 claims decision-title is still --font-ui; the same commit set it to --font-prose (EvidencePages.ts:88) and F-34-11 is closed. P5's inline-style "zero" contradicts finding 4. Correct the phase record before closeout.
8. **(L) Dead shell selector.** ShellCss.ts:49 keeps ui-select-trigger:focus-visible for an element that no longer renders anywhere — the audit asked for one focus grammar.
9. **(L) Closeout artifacts stale.** run.json still says implementation/tests "pending — S3" for R-34-01..04 (updated: 2026-12-03) although all five phases are committed; the working tree carries uncommitted regenerated verify-ui/layout evidence (docs/assets/runs/25-context-page/verify-ui/*, runs/25-context-page/evidence/layout/*). Commit or restore them so the review base equals HEAD.

## What is genuinely good

- The three mutation probes all fail their target test and only it — the guards are load-bearing, not decorative.
- The token layer is now provably alias-free, with census tests for undeclared refs, raw hex, raw font sizes/line-heights/radii and literal tracking across nine sources.
- P3's one-frame convergence, P4's single state grammar and DEC-34-13's byte-identical settings write are implemented with real guards, and the DevTools/verify-ui evidence trails exist per phase.
