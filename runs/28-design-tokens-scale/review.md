# Run 28 — design-tokens-scale · Independent review (rev28)

Reviewer: **rev28** (not the author, not the verifier). Reviewed at HEAD
`f4f5ad2` (source identical to repair `276f62a`; only docs/run.json changed
after it). Commits reviewed: `a8ac2f3` (P1), `989a689` (P2), `44a1b17` (P3),
`276f62a` (repair).

## Verdict: **APPROVE** — no blocking findings

The token layer genuinely governs the five CSS-emitting sources, the eight
dense-role exceptions are honest named roles with real consumers, the
`--radius-pill` amendment is sound, and every gate passes on re-run. The
findings below are non-blocking: a stale gate record, three latent regex gaps in
the string guards, and minor run.json hygiene.

---

## Gate output (re-run by rev28 at HEAD)

| Gate | Result |
|---|---|
| `tsc -p tsconfig.json` | **0 errors** |
| `tsc -p tsconfig.test.json` | **0 errors** |
| `scripts/build-client.mjs` | **byte-identical** — sha256 `e137ed607ff919a3b725bbbdcf04e310db110b09bde6bd09c746b61d86dcf7ec`, 2,320,637 chars |
| `pnpm test` (package.json script) | **359/359 pass, 0 fail** |
| `scripts/run-state.mjs run.json` | **valid** |
| `scripts/paper-sync.mjs check run.json` | **paper matches run.json (8 nodes)** |

Note: the suite is **359** tests, not the **357** recorded in run.json E-28-14 /
verification.md §8 (see NB-1).

---

## Per-requirement assessment

### R-28-01 — one type scale, documented minimum, named exceptions — **covered**

- tokens.ts defines the six canonical steps (30/20/19/14/13/12) plus eight named
  dense-role exceptions (kpi 18, detail 17, table-name 12.5, caption 10.5,
  mono-meta 10, mono-sub 9.5, mono-fine 9, ceiling 22) — 28 size/line pairs.
- A full grep of the five sources finds **zero** raw `font-size`/`line-height`
  px literals; every occurrence resolves to `var(--type-*-size|line)`. The only
  non-token values are the documented unitless chevron `lineHeight: "1"`
  (Overview.ts 763/799/835/859/873) and `font: inherit` shorthands.
- The closed-set guard enforces the forward direction (a referenced-but-unnamed
  `--type-*-size` fails). It does **not** enforce the reverse (an unused named
  token is allowed), so `--type-display: 30px` is defined-but-unreferenced —
  recorded, not a regression.

### R-28-02 — six canonical radius roles, actually wired — **covered**

- Seven radius tokens (`chip 4 / input 6 / card 8 / popover 10 / modal 12 /
  round 50% / pill 999px`) are defined and, except `--radius-modal`, each is
  reference-checked by the guard.
- Zero raw `border-radius`/`borderRadius` px or `50%` remain; the only
  non-token radius is `var(--dsw-radius-md, 8px)` (index.ts:424), a documented
  host-token fallback the guard rightly does not flag.

### R-28-03 — one hairline and border palette — **covered**

- `--hairline`/`#E3E3E1` deleted, `--row-line` #F0F0EE → #F0F0F0,
  `--disabled` #D6D6D3 added and wired to the `[aria-disabled]` rule.
- All 25 hex literals in the source tree live in tokens.ts alone; the five
  sources carry zero raw border hex. Live computed border-colours match the
  palette (no rgb(227,227,225) / rgb(240,240,238)).

---

## Findings

### Blocking

None.

### Non-blocking

1. **NB-1 — stale suite gate record.** run.json E-28-14 and verification.md §8
   record `357/357`, but the package.json test script runs **359** tests
   (`359/359 pass, 0 fail` at HEAD). Source is byte-identical to `276f62a`
   (`git diff 276f62a HEAD -- packages scripts` is empty), so the recorded
   count is simply wrong. Fix the run.json/verification number; the gate itself
   passes.

2. **NB-2 — three latent regex gaps in the string guards** (none currently
   exploited — grep confirms all values are tokenised):
   - `/font:\s*\d+(\.\d+)?px/` misses a weight/style-prefixed shorthand
     `font: 600 13px/18px 'Geist Mono'` (demonstrated).
   - `fontSize`/`borderRadius`/`lineHeight` regexes require quotes, so
     backtick template literals and bare numbers (`borderRadius: 13`, which
     React renders as 13px) are invisible.
   - The hairline/bundle guards are finite negative lists (deleted values only);
     a *new* raw border hex like `border: 1px solid #EAEAEA` would pass both.
   These are hardening opportunities, not defects today.

3. **NB-3 — S2B stage hygiene.** run.json marks S2B `in_progress` while all five
   S2B todos are `done` (and the plan/token-inventory/TDD/phases are complete).
   The validator accepts it, but the stage should be `done`; `in_progress`
   understates the run's actual progress.

4. **NB-4 — plan-vs-implementation delta on the fifth source.** S2B's plan and
   tokenInventory enumerated four sources (PageFrame/EvidencePages/Overview/
   RouterPage); `packages/plugin/client/index.ts` (the settings section) was
   folded in during repair as a fifth source (F-28-02). This is consistent with
   the run's "everywhere" title — a repair, not a scope change — but it is
   recorded as a finding/repair, not as an S1/S2B requirement amendment. Minor
   traceability nit.

5. **NB-5 — `--type-ceiling` comment/code drift.** The token comment says
   "ceiling value (Geist)", but `.router-ceiling-value` (EvidencePages.ts:111)
   sets only size/line/colour and inherits font-family. Harmless, but the comment
   overstates what the token enforces.

---

## Assessment of the review questions

1. **Governance** — the token layer *does* govern all five sources. Grep found
   zero raw font-size/line-height/radius/border-hex outside tokens.ts and the two
   documented exceptions. No "fourth source file": RouterIcon.ts, mount.ts,
   preview.ts, tab-mounts.ts, evidence-client.ts, keys.ts and evidence.fixtures.ts
   all emit no raw styles, and the five guarded files are exactly the five CSS
   emitters (PageFrameCss / EvidenceContentCss / ScopeStyle / ShellCss + index.ts
   settings).

2. **Exceptions** — honest. All eight have ≥1 real consumer (verified: kpi 2,
   detail 1, table-name 4, caption 8, mono-meta 17, mono-sub 19, mono-fine 15,
   ceiling 1). 17/18 preserve approved sizes rather than changing them; the 18px
   KPI is also reused for the mobile decision-title (EvidencePages.ts:216) — a
   mild semantic stretch, not a loophole. The 22px ceiling is the most "one-off"
   (a single display value larger than the title), but DEC-28-06 names it
   explicitly and rejects the 20px remap because it would change an approved
   screen. No exception launders an arbitrary size.

3. **DEC-28-08 pill** — sound. `50%` on the 40×22 switch track renders an
   ellipse (20×11 radii); `999px` yields a proper capsule. Verified usage:
   `--radius-pill` only on the 40×22 track; `--radius-round` (50%) only on
   square 6×6/9×9/16×16 dots. No site uses 50% where a pill was needed, or vice
   versa.

4. **Guard quality** — the verifier proved the bundle guard fails correctly on
   removing `--disabled`. Spot-checks show the raw-size/radius regexes miss
   weight-prefixed `font:` shorthand, template literals and bare numbers
   (NB-2); the popover test reads source text, so it cannot see a live-DOM bridge
   regression (covered instead by the computed-style table + DevTools). All gaps
   are latent, none exploited.

5. **Scope honesty** — the settings-section fold-in is in-scope (the run claims
   "everywhere"); the dead responsive-rule deletion is cleanup of a documented
   exception that never rendered; DEC-28-07 tracking drift is a proper scope cut
   recorded as open follow-up F-28-01. None warranted a separate run.

---

## Three next fixes

1. **Correct the gate record** — update run.json E-28-14 / verification.md §8 and
   the S6 summary from `357/357` to `359/359` so the record matches the
   actual package.json suite.
2. **Harden the string guards** — widen `RAW_FONT_SIZE` to cover
   `font:\s*(?:italic\s+|\d{3}\s+)*\d+(\.\d+)?px`, add a template-literal
   and bare-number form for `fontSize`/`borderRadius`/`lineHeight`, and add a
   positive "all borders use `var(--line|--stroke|--disabled|--row-line)`"
   assertion so a new raw border hex fails instead of relying on the finite
   negative list.
3. **Flip S2B to `done`** in run.json (all five todos are complete) and mirror
   the tick on the Paper stage row so paper-sync and run-state reflect the real
   progress.
