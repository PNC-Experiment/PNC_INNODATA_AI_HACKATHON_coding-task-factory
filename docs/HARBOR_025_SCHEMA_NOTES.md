# Harbor v0.25.0 Contract Notes

These notes were taken from the `harbor==0.25.0` wheel and exercised with the installed CLI
(`harbor --version` → `0.25.0`).

## Package layout

Observed task paths (`harbor/models/task/paths.py`):

- `task.toml`
- `instruction.md`
- `environment/Dockerfile` or a compose file
- `solution/solve.sh` (staged to `/solution` for the Oracle agent only)
- `tests/test.sh` (staged to `/tests` after the agent phase)

## `task.toml`

Observed `TaskConfig` (`harbor/models/task/config.py`):

- `schema_version` defaults to `"1.4"`.
- `[task]` metadata: `name` must be `org/name`, plus `version`, `description`, `authors`, `keywords`.
- `[metadata]` is free-form.
- `[environment]`: `build_timeout_sec`, `cpus`, `memory_mb`, `network_mode`, etc. The Docker build
  context is the task's `environment/` directory and the Dockerfile is `environment/Dockerfile`.
- `[agent]`: `timeout_sec`, network policy.
- `[verifier]`: `timeout_sec`, network policy.
- `[solution]`: `env`.
- Single-step tasks need no `[[steps]]`.

Generated tasks pin the full upstream commit, archive/source hashes, `pipeline`/`pipeline_version`,
`variant_seed`, and F2P/P2P counts in `[metadata]`.

## Verifier contract

`harbor/verifier/verifier.py` and `harbor/models/trial/paths.py`:

- The verifier executes `/tests/test.sh` inside the environment.
- The reward is read from `/logs/verifier/reward.txt` or `/logs/verifier/reward.json`.
- A missing reward file is an error, not zero reward.

`tests/test.sh` writes `1.0` / `0.0` to `/logs/verifier/reward.txt` and keeps `f2p.log`, `p2p.log`,
`metrics.json`, `integrity.log` and `failures.log` under `/logs/verifier/`. Only `reward.txt` is
written for Harbor; the detailed object goes to `metrics.json` so Harbor never parses an unexpected
reward schema.

## Local contract overrides

The same `test.sh` runs locally with:

- `HARBOR_REPO_ROOT` (default `/repo`)
- `HARBOR_TESTS_ROOT` (default `/tests`)
- `HARBOR_LOGS_ROOT` (default `/logs`)
- `HARBOR_SOLUTION_ROOT` (default `/solution`)

The local harness uses a disposable hardlink workspace and never symlinks the whole `node_modules`
tree, because `node_modules/zod -> ../packages/zod` would otherwise resolve to the upstream source
instead of the patched workspace copy.

## Lint

`harbor lint <task>` passes on all five generated tasks. The generated `task.toml` includes:

```toml
[metadata.harbor.lint]
ignore = ["shared-verifier"]
```

The `shared-verifier` warning is intentional: all tasks share the same verifier script contract.

## Run results

`harbor run -p <task> -a nop|oracle -k 1 -o <dir> --no-delete -y` writes a job-level
`result.json` under `<dir>/<job>/` and a trial-level `result.json` under `<dir>/<job>/<trial>/`.
Rewards are at `trial_results[].verifier_result.rewards.reward`. The GitHub Actions workflow asserts
these values and records the verifier logs.
