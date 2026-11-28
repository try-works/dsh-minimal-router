# Run 09 review brief

Repo: /Users/erik/DEV/dsh-local-router. You are independent; you did not write this code.
Run: 09-model-capabilities (T-014), page p-K-0. Requirements R-09-01..04 in runs/09-model-capabilities/run.json.

## Audit
- Diff: git log --oneline c38e819..HEAD ; inspect packages/plugin/lib/{engine-adapter.js,index.js,evidence.js}, packages/domain/src/evidence.ts, packages/ui/src/EvidencePages.ts (Engine strip + capabilities), tests.
- Run: NODE=/Users/erik/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/node/bin/node ; cd /Users/erik/DEV/dsh-local-router ; "$NODE" --experimental-strip-types --test $(node -e "const p=require('./package.json'); console.log(p.scripts.test.replace(/^node --experimental-strip-types --test /,''))") ; "$NODE" node_modules/typescript/bin/tsc -p tsconfig.json ; "$NODE" node_modules/typescript/bin/tsc -p tsconfig.test.json
- Read runs/09-model-capabilities/verification.md (independent verifier: all PASS).
- Inspect docs/assets/runs/09-model-capabilities/engine-capabilities-1440.png with read_image.
- Judge: R-09-01 engine/health capabilities + Engine strip/warning; R-09-02 drift fingerprints + last-good + tests; R-09-03 invalidation on resident change + test; R-09-04 image serialization + probe evidence. Look for correctness gaps, misleading claims, missing tests.

## Output
Write runs/09-model-capabilities/review.md (only write): verdict APPROVE/REVISE/BLOCK, per-requirement PASS/PARTIAL/FAIL with evidence, findings by severity. Reply with verdict + max 5 findings.