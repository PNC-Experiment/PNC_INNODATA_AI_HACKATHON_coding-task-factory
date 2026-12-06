# Next session handoff

## Where things stand

The Coding Task Factory is implemented and working in `coding-task-factory/`:

- zero-dependency TypeScript, run with `node bin/ctf.js ...` (Node 22);
- four generated and validated challenge bundles in `generated_challenges/`;
- all four `VALIDATED` (baseline absent, reference verified, mutation detected, integrity pass);
- distinctness `DISTINCT`; repeatability consistent over two runs;
- FC1–FC9: 8 VERIFIED, FC8 PARTIAL (no sandbox runtime available).

## Environment facts

- Target baseline: `Sample_RUN_1/baseline_worktree` at
  `45eda35c5a68ee3d33917479d6da7f30c3b6c28f`.
- Disposable PostgreSQL ran from `Sample_RUN_1/tools` on `127.0.0.1:55432`;
  verification database `ctf_verify_1`.
- No Docker/Podman/bubblewrap → validation needs `--unsafe-local`.
- The sample app's `node_modules` is symlinked into baseline worktrees.

## How to resume

```bash
cd coding-task-factory
node bin/ctf.js selftest
node bin/ctf.js compare --batch generated_challenges
node bin/ctf.js gates
node bin/ctf.js validate --challenge generated_challenges/CTF-2026-001 \
  --repo ../Sample_RUN_1/baseline_worktree \
  --db-url postgres://postgres@127.0.0.1:55432/ctf_verify_1 --unsafe-local
```

## Next priorities

1. If a container runtime becomes available, verify FC8 and record the evidence.
2. If LLM credentials are available, run `generate --ai-review` and record that the
   output is live (not `simulated`).
3. Add more seeds/targets; keep the grounding and validation gates.
