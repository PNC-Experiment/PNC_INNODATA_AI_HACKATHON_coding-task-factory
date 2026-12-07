# Security and Provider Disclosure

## Secrets

- No API keys, tokens, passwords or private credentials are present in task packages, manifests,
  reports or logs.
- Tasks require no network access at verification time: `environment`, `agent` and `verifier` all
  use `network_mode = "no-network"`.
- No external service, database or credential is required by feature tests or regression tests.

## Execution isolation

- Task packages target Docker through `environment/Dockerfile` and Harbor's container execution.
- The development host could not start containers: Docker is installed and the daemon starts with
  the `vfs` storage driver, but container creation fails at `Error creating mount namespace before
  pivot: operation not permitted` because the host has no effective capabilities and cannot
  `unshare`. Local validation is a Harbor-contract harness, not a security sandbox, and is not
  claimed as one. Real Docker isolation runs in GitHub Actions.
- Hidden tests live in `tests/`; Harbor stages them after the agent phase. `solution/` is staged only
  for the Oracle agent. The agent's working directory is `/repo`.
- `tests/test.sh` restores every P2P test from the verifier-owned `tests/regression/` copy before the
  regression run, so an agent cannot weaken the regression suite by editing repository tests.
- The Docker image creates its own baseline git commit from the pinned tarball; the reference patch
  is never copied into the image.

## Supply chain and provenance

- Baseline is pinned to a full SHA and a vendored `git archive` tarball (SHA-256
  `458f0334064e952270939b5fb6248214e5bc099af634f8c43134aa3a2cd0ab83`).
- Docker base image `node:22-bookworm` is a public upstream image.
- Dependency installation uses the repository's `pnpm-lock.yaml`; the `nub@0.8.3` package manager
  named by upstream is not in the public npm registry, so pnpm 10.12.1 is used with install scripts
  skipped and strict package-manager checking disabled. Skipping scripts avoids the `packages/docs`
  postinstall that would otherwise require `nub`.
- Generated packages are self-contained: the task tarball, feature test, regression tests, runner
  configs and reward logic are all under the task directory.

## Disclosure

Models/services used to generate or score the tasks: none. Tools used: opencode CLI, Node.js 22,
pnpm 10.12.1, git, Python 3.11/3.12, PyPI Harbor 0.25.0 (lint/schema and CI real runs). No AI provider
API was called by the factory. Docker/Harbor trials were not executed on the development host; they
are executed by the `harbor` GitHub Actions workflow.
