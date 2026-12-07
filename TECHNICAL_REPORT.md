# Technical Report

## Baseline

Repository `colinhacks/zod`, tag `v4.6.7`, commit
`b500a2ee95134f81d74da7911d7378dd2853d042` (2026-10-12), version 4.6.7, MIT. The baseline archive is
vendored for every task and its SHA-256 is recorded in `task.toml` and `provenance/task.json`.

Build: `zshy --project tsconfig.build.json` exit 0 (`evidence/baseline-build.log`). The full runtime
suite passed 8319 tests with 2 skipped and 2 initial failures caused by a stale treeshake build and a
5-second generative-test timeout; the targeted recheck passed 5/5 after rebuilding and raising the
timeout (`evidence/baseline-recheck.log`). `attw.test.ts` fails only because skipped install scripts
make the harness print a warning into fail-on-console (`evidence/baseline-attw.log`). These baseline
quirks are disclosed rather than hidden, and the generated P2P manifests use the schema-family test
files that pass reliably.

## Factory design

The official factory is `pipeline/` (standard-library Python). A template declares a new public API,
one or more exact edits to `packages/zod/src/v4/classic/schemas.ts`, a self-contained F2P test, a
mutation and instruction content. Generation applies the edits, builds a unified patch, and probes
three states in a disposable hardlink workspace:

1. unpatched baseline — every F2P test must fail;
2. reference patch — every F2P test must pass and every P2P test must keep passing;
3. mutated reference — at least one F2P test must fail.

These probes are invariants, not best-effort checks: generation aborts on a false-positive NOP test,
a regression, or an undetected mutation. The resulting F2P/P2P name lists and hashes are written into
the task package. Nine templates across six families are available; the canonical five are the
number/string/array/date/map selection generated with seed `pnc-innodata-2026`.

The legacy TypeScript factory under `factory/` is preserved as a prototype and is not used by the
shipped tasks; see `factory/LEGACY.md`.

## Task design

Each task adds a new public method to an existing Zod schema family:

| Task | API | Family | Semantics |
|---|---|---|---|
| `ZOD-467-001-number-clamp` | `z.number().clamp(min, max)` | number | inclusive range transform; eager bound validation |
| `ZOD-467-002-string-truncate` | `z.string().truncate(maxLength, suffix?)` | string | Unicode-safe truncation with optional suffix |
| `ZOD-467-003-array-unique` | `z.array(...).unique({ key? })` | array | stable de-duplication; NaN/object support |
| `ZOD-467-004-date-add-days` | `z.date().addDays(days)` | date | calendar-day offset without mutating input |
| `ZOD-467-005-map-invert` | `z.map(...).invert()` | map | value-to-key inversion with duplicate detection |

Absence was proven by grep at baseline. Each reference patch is a small, readable TypeScript change;
each hidden test asserts observable parsing behavior, not patch text. Regression tests are Zod's own
existing suites for the same schema family, restored from verifier-owned pristine copies before the P2P
run.

## Harbor package

Each package contains `task.toml` (schema version 1.4), `instruction.md`, `solution/solve.sh` plus
`solution/feature.patch`, `tests/test.sh`, `tests/feature.test.ts`, Vitest configs, F2P/P2P
manifests, `tests/check_reward.mjs`, pristine `tests/regression/` files, `provenance/task.json`, and
`environment/Dockerfile` with the pinned tarball. The verifier writes
`/logs/verifier/reward.txt`, which is exactly what Harbor 0.25 reads; detail goes to `metrics.json` to
avoid Harbor parsing an unexpected reward object.

`test.sh` supports Harbor's default `/repo`, `/tests`, `/logs`, `/solution` paths and environment
overrides for local harnesses. It restores every regression test from `tests/regression/` before
running P2P, so an agent cannot weaken the suite by editing repository tests.

## Validation evidence

- Local Harbor contract: 5/5 tasks, NOP `0.0`, Oracle `1.0`, mutation detected (rewards 0.0–0.25),
  regression-test tamper restored (`evidence/harbor-local/summary.json`).
- Harbor 0.25 lint: 5/5 pass (`evidence/harbor-lint.json`).
- Structure: 5 tasks, unique IDs, schema and manifest checks pass (`evidence/structure.json`).
- Distinctness: 5 families, 5 unique APIs, max patch overlap 0.4667, max test overlap 0.3684
  (`evidence/distinctness.json`).
- Repeatability: byte-identical regeneration; shipped tasks match a fresh generation apart from
  probe-derived fields (`evidence/repeatability.json`).
- Real Docker/Harbor: executed by `.github/workflows/harbor.yml`; results and verifier logs are
  recorded under `evidence/harbor-ci/` after each push to `main`.

## Real Harbor execution

The development host cannot start containers: Docker is installed and the daemon starts with the
`vfs` storage driver and networking disabled, but container creation fails at
`Error creating mount namespace before pivot: operation not permitted` because the host has no
effective capabilities (`CapEff=0`) and cannot `unshare`. Harbor 0.25.0 itself is installed and
`harbor lint` runs. The GitHub Actions workflow provides the Docker-capable environment; it runs NOP
and Oracle for every discovered task, asserts the expected rewards, uploads artifacts, and commits a
summary plus verifier logs. See `docs/ENVIRONMENT_BLOCKER.md`.

## Originality and impact

The tasks are feature additions, not bug fixes, and each exercises a different schema family and
public API. The factory is reusable: a new template only needs an exact edit, a baseline-failing test
and a mutation, and the pipeline re-proves NOP/Oracle behavior before shipping. The generated
instructions include repository context, required API, acceptance criteria and edge cases so a coding
agent can work without seeing the hidden tests.
