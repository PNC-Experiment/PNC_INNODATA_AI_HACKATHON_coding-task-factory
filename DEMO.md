# Demo and Walkthrough Instructions

1. Show baseline identity: `git -C upstream/zod log -1 --format='%H %d %ci'` and `docs/BASELINE_MANIFEST.json`.
2. Show absence: `cat evidence/feature-absence-check.txt`.
3. Show one task package: `find tasks/ZOD-467-001-number-clamp -type f`.
4. Show NOP analogue: open `evidence/local/ZOD-467-001-number-clamp/nop-f2p.json` (0 passed, 4 failed) and `nop-p2p.json` (33/33 passed).
5. Show Oracle analogue: `oracle-f2p.json` (4/4) and `oracle-p2p.json` (33/33).
6. Show mutation: `cat evidence/mutation/ZOD-467-001-number-clamp/mutant.exit` → 1 (detected).
7. Show distinctness: `cat evidence/distinctness.json`.
8. State the blocker honestly: `cat docs/ENVIRONMENT_BLOCKER.md`. Do not demonstrate Harbor as passing.
9. On a Docker-capable machine, run the NOP/Oracle commands from `README.md` and record the reward files.
