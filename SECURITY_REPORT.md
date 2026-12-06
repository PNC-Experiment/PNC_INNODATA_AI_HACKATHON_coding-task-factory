# Security and Provider Disclosure

## Secrets

- No API keys, tokens, passwords or private credentials are present in task packages, manifests, reports or logs.
- Tasks require no network access at verification time (`network_mode = "no-network"` for environment, agent and verifier).
- No external service, database or credential is required by feature tests or regression tests.

## Execution isolation

- The generated packages target Docker via `environment/Dockerfile` and Harbor's container execution.
- Docker isolation was **not executed** in this environment: Docker is unavailable (see `docs/ENVIRONMENT_BLOCKER.md`). Local Vitest runs are not a security sandbox and are not claimed as one.
- Hidden tests live in `tests/`; Harbor copies `/tests` into the container only after the agent phase. `solution/` is copied to `/solution` by the OracleAgent only. The agent's normal working directory is `/repo`.
- The Docker image creates its own baseline git commit; the reference patch is never copied into the image.

## Supply chain and provenance

- Baseline is pinned to a full SHA and a vendored `git archive` tarball (SHA-256 `458f0334...0ab83`).
- Docker base image `node:22-bookworm` is a public upstream image.
- Dependency installation uses the repository's `pnpm-lock.yaml`; the `nub@0.8.3` package manager named by upstream is not in the public npm registry, so pnpm 10.12.1 is used with strict package-manager checking disabled.

## Disclosure

Models/services used: none invoked for task generation or scoring. Tools used: opencode CLI, Node.js 22.23.5, pnpm 10.12.1, git 2.39.5, Python 3.11.2, PyPI Harbor 0.25.0 wheel (schema inspection only). No AI provider API was called. No Docker/Harbor execution occurred.
