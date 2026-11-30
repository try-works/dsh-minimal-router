# AGENTS.md — prose, JSON, tables: what the numbers say

Tokenizer gpt-tokenizer o200k_base (cl100k within 0.5%). Original: 16,362 B / 4,096 tokens.
Artifacts: agents.tight.md, agents.tables.md, agent.config.json, REPORT.md; scripts *.mjs.

## Round 1-2 — static size

| Variant | tokens | vs original |
|---|---|---|
| original | 4,096 | — |
| tightened prose | 3,459 | −15.6% |
| agent.config.json (readable) | 5,543 | +35.3% |
| agent.config.min.json | 3,828 | −6.5% |
| same content as nested Markdown | 4,419 | +7.9% |

Same facts, five shapes: a colon list always beats JSON; JSON loses hardest on wide records (field names re-paid per row).

## Round 3 — growth over time

29 commits, 2,163 → 4,096. 16 addition-only commits (1,268 tokens, 44%), 13 revision commits (1,598 added + 933 removed, 3.8x churn). Keyed facts make revisions cheap: one Engine fact flip cost 259 tokens across two homes, 61 with one home, ~2 keyed. A whole-file JSON pays back at ~6 revisions; a facts block at 1-2.

## Round 4 — structure as readability (tables)

Measured cost of turning lookup sets into tables (minimal pipes, no padding, full cell text):

| Table | rows | delta |
|---|---|---|
| read order | 8 | +24 |
| packages | 4 | +8 |
| knowledge plugins (3 col) | 4 | +1 |
| gates | 5 | +8 |
| **all four** | | **+41 (1.0% of 4,096)** |
| alignment padding (optional) | | +9 per table, no rendering gain |
| paying for them: drop version list duplicated from vendor/VENDOR.json | | −24 |

Syntax cost is ~2-3 tokens per row + ~8 per header. agents.tables.md: 3,476 (−15.1% vs original, +0.5% vs tight prose).

Design rules that keep it readable:
1. Tables for **lookup sets** (a reader finds one record by key): read order, packages, plugins, gates.
2. Tables never for **rules with rationale**: a cell cannot hold "because", and emphasis disappears. The 34 workflow bullets stay prose.
3. Keep cells under ~80 chars; the 4-column plugins table produced 122-char cells and wrapped everywhere, 3 columns with "Start -> then" chained reads better.
4. Do not pad pipes in source (+9/table, zero rendering difference).
5. Tables also fix the round-3 problem: a revision becomes a one-line diff instead of a reflowed paragraph.

## Bottom line

- JSON: loses on tokens in every shape, wins only on revision addressability, and only if the schema enforces one home (mine did not).
- Tables: cost ~1% of the file, pays back immediately in scanability and in atomic revisions; the dedupe of duplicated pins covers 60% of the cost.
- Prose: still right for rules, rationale and emphasis, and for anything that grows by addition (44% of this file's growth).
