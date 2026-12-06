# Technical Report

## Baseline

Repository `colinhacks/zod`, tag `v4.6.7`, commit `b500a2ee95134f81d74da7911d7378dd2853d042` (2026-10-12), version 4.6.7, MIT. Baseline archive is vendored for every task.

Build: `zshy --project tsconfig.build.json` → exit 0 (`evidence/baseline-build.log`).
Runtime Vitest suite: 8319 passed, 2 skipped, 2 failed in the first run due to a stale treeshake build and a 5-second compile-generative timeout; the targeted recheck passed 5/5 after rebuilding and raising the timeout (`evidence/baseline-recheck.log`). `attw.test.ts` fails only because skipped install scripts make the harness print a warning into fail-on-console (`evidence/baseline-attw.log`). This is disclosed, not hidden.

## Task design

Each task adds a new public method to an existing Zod schema family. Absence was proven by grep at baseline (0 matches for all five names). Each reference patch is a small, readable TypeScript change; each hidden feature test asserts observable parsing behavior, not patch text. Regression tests are Zod's own existing suites for the same schema family.

## Harbor package

Each package contains `task.toml` (schema_version 1.4), `instruction.md`, `solution/solve.sh` + `solution/feature.patch`, `tests/test.sh`, `tests/feature.test.ts`, runner configs, `fail_to_pass.json`, `pass_to_pass.json`, `tests/check_reward.mjs`, and `environment/Dockerfile` plus the pinned source tarball. The verifier writes `/logs/verifier/reward.txt` exactly as Harbor 0.25 expects.

## Local validation (not Harbor)

- NOP analogue: 5/5 tasks, feature tests 0 passed (4–5 failures each), regression tests 100% passed.
- Oracle analogue: 5/5 tasks, feature + regression tests 100% passed.
- Mutation: 5/5 semantically broken implementations detected.
- See `evidence/local/summary.json`, `evidence/mutation/`.

## Blocker

Harbor NOP/Oracle runs were not executed because Docker cannot run on this host (`CapEff=0`, no socket, no systemd, `unshare` EPERM) and Harbor 0.25 requires Python >=3.12 (host has 3.11.2). The exact remediation is in `docs/ENVIRONMENT_BLOCKER.md`.

## Factory

The original Factory is preserved intact under `factory/`. Harbor export tooling is added under `factory/tools/` (`harbor_generate.py`, `harbor_package_tasks.py`). It is not yet wired into the legacy `ctf` CLI; this is an integration gap, not claimed complete.
