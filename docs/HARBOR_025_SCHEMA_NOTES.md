# Harbor v0.25.0 Schema Notes

The `harbor==0.25.0` wheel was downloaded from PyPI and inspected directly (not the latest docs).

Observed package layout (`harbor/models/task/paths.py`):
- `task.toml`
- `instruction.md`
- `environment/Dockerfile` or compose file
- `solution/solve.sh` (copied to `/solution`; OracleAgent only)
- `tests/test.sh` (copied to `/tests` after the agent phase)

Observed `TaskConfig` (`harbor/models/task/config.py`):
- `schema_version` default `"1.4"`
- `[task]` package metadata (`name` must be `org/name`, `version`, `description`, `authors`, `keywords`)
- `[metadata]` free-form mapping
- `[environment]` (`build_timeout_sec`, `cpus`, `memory_mb`, `network_mode`, ...)
- `[agent]` (`timeout_sec`, network policy)
- `[verifier]` (`timeout_sec`, network policy, environment mode)
- `[solution]` (`env`)
- Single-step tasks need no `[[steps]]`

Verifier contract (`harbor/verifier/verifier.py`, `harbor/models/trial/paths.py`):
- Execute `/tests/test.sh` inside the environment.
- Reward is read from `/logs/verifier/reward.txt` or `/logs/verifier/reward.json`.
- A missing reward file is an error, not a zero reward.

The generated `test.sh` writes `1.0`/`0.0` to `/logs/verifier/reward.txt` and keeps logs under `/logs/verifier/`.

Because the harbor CLI is not installed, these are schema-level, not runtime, validations.
