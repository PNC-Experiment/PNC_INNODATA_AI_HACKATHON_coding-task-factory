# Coding Task Factory (Python)

The official Task 1 factory. It turns a pinned repository baseline plus declarative feature
templates into validated Harbor task packages. It is standard-library-only Python and does not
depend on the legacy TypeScript factory under `factory/`.

## Commands

```bash
python3 pipeline/factory.py doctor   --repo .
python3 pipeline/factory.py generate --repo . --out tasks --count 5 --seed pnc-innodata-2026
python3 pipeline/factory.py validate --repo . --tasks tasks --out evidence/harbor-local
python3 pipeline/factory.py lint     --tasks tasks --out evidence/harbor-lint.json
python3 pipeline/factory.py report   --repo . --tasks tasks --evidence evidence
python3 pipeline/factory.py all      --repo . --out tasks
```

- `doctor` checks the repository pin, baseline archive hash, source hash, license, Node/pnpm/git,
  Docker daemon and Harbor binary. Probe readiness and Harbor readiness are reported separately;
  pass `--strict` to exit nonzero when probe dependencies are missing.
- `generate` selects templates, applies each template's exact edits to the baseline source, probes
  the unpatched baseline and the reference patch, and emits a task package per template.
- `validate` executes the shipped `tests/test.sh` against a fresh baseline workspace for three
  cases: NOP, Oracle, and a mutation of the reference patch.
- `lint` runs `harbor lint` on every package.
- `report` writes `TASK_INDEX`, `COMPLIANCE_MATRIX`, distinctness/repeatability/final reports and
  JSON evidence.
- `all` chains doctor, generate, validate, lint and report.

Flags: `--templates` selects explicit catalog keys or task IDs; `--seed` shuffles catalog order;
`--no-probe` reuses the existing task trees and skips Node probes; `--deps` points the probe
workspace at an existing `node_modules` tree; `--keep-workspace` keeps the temporary validation tree.

## Modules

| Module | Responsibility |
|---|---|
| `taskfactory/util.py` | hashes, TOML helpers, shell execution, tarball extraction, hardlink trees |
| `taskfactory/repo.py` | baseline pin, archive/source hashes, license, tool discovery, `doctor` |
| `taskfactory/catalog.py` | nine templates across six families, exact edits and F2P tests |
| `taskfactory/generate.py` | edit application, unified patch, baseline/Oracle/P2P probes, package emission |
| `taskfactory/localrun.py` | local Harbor-contract NOP/Oracle/mutation/integrity harness |
| `taskfactory/reports.py` | structure, distinctness, repeatability, compliance and index reports |
| `harbor_ci.py` | parse trial-level Harbor results, assert NOP/Oracle, record CI evidence |
| `factory.py` | CLI entry point |

## Template contract

A template declares:

- `key`, `task_id`, `title`, `family`, `difficulty`
- `feature_api`, the source file's existing test file (`p2p_test`), and absence markers
- one or more exact `Edit(old, new)` replacements into the baseline source
- a self-contained `feature_test` that imports `zod/v4`
- objective, required API, acceptance criteria and edge cases for `instruction.md`
- an exact mutation `find`/`replace` used to prove the tests reject a semantically wrong patch

Generation fails if an edit anchor is missing or non-unique, if the feature already appears, or if
any feature test passes on the unpatched baseline. Those guards prevent false-positive NOP tasks.

## Validation invariants

1. Every F2P test must fail on the unpatched baseline.
2. The Oracle patch must make every F2P test pass and keep every P2P test passing.
3. The mutation must be detected (reward below 1.0).
4. `harbor lint` must pass.
5. Regeneration with the same seed must be byte-identical.
6. The shipped tasks must match a fresh generation apart from probe-derived fields.

## Generated package

```
<TASK_ID>/
├── task.toml                 Harbor schema 1.4, no-network environment/verifier
├── instruction.md            repository, objective, API, acceptance, edge cases, constraints
├── solution/solve.sh         applies feature.patch in /repo
├── solution/feature.patch    unified diff against the pinned baseline
├── tests/test.sh             Harbor verifier entry point; restores regression tests; writes reward.txt
├── tests/feature.test.ts     hidden F2P tests
├── tests/fail_to_pass.json   F2P test names captured from the probe
├── tests/pass_to_pass.json   P2P test names captured from the baseline
├── tests/check_reward.mjs    F2P fraction, zero on any P2P failure; writes metrics.json
├── tests/vitest.*.config.ts  source-condition Vitest configs
├── tests/regression/         pristine P2P test files restored before every P2P run
├── provenance/task.json      generation metadata and hashes
└── environment/Dockerfile    node:22-bookworm + pinned tarball + pnpm install --ignore-scripts
```

The verifier only writes `reward.txt` for Harbor. Detailed counts and failures go to `metrics.json`
so Harbor does not read a malformed reward object.

## Local workspace

The local harness extracts the pinned tarball into `evidence/.work` and hardlinks
`upstream/zod/node_modules` into it. It never symlinks the whole `node_modules` tree: that would make
the workspace `node_modules/zod -> ../packages/zod` link resolve to the upstream source instead of
the patched workspace copy. The same reason is why local validation is a contract harness rather
than a claimed Docker run.

## Adding a template

1. Add a `Template` to `catalog.CATALOG` with a unique key/ID, family, exact edits, F2P test,
   absence markers, instruction content and mutation.
2. Run `generate --templates <key>` into a temporary directory.
3. Run `validate` and `lint` on the result.
4. Add the template to a generation command or let selection auto-fill by family.

## CI

`.github/workflows/ci.yml` runs the pipeline tests and Harbor 0.25 lint.
`.github/workflows/harbor.yml` discovers every task, runs real NOP and Oracle trials on Docker,
asserts `0.0`/`1.0`, uploads artifacts, then records a summary and verifier logs under
`evidence/harbor-ci/`.
