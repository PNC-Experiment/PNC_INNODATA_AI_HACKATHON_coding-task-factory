# Design decisions

| # | Decision | Alternatives considered | Why |
|---|---|---|---|
| D1 | Plain TypeScript executed by Node 22 type stripping; zero runtime dependencies | tsx/ts-node + tsc build; bundled deps | Removes 100+ MB of dependency risk, works offline, no build step. Node 22.23.5 verified to run `.ts` and `node --test` on `.ts`. |
| D2 | CLI-first | Web dashboard | Judging rewards a working implementation; a CLI is testable and scriptable. A UI adds no core capability. |
| D3 | Challenge seeds are repository-grounded catalog entries | Fully autonomous LLM task invention | No LLM credentials are available here, and ungrounded generation cannot be validated. Grounding checks make each seed provably applicable to the target. |
| D4 | The tester is the acceptance suite | Separate hand-written acceptance tests + tester | Avoids two drifting suites. The tester is itself frozen, hashed and mutation-checked; `tests/run-tests.mjs` wraps it. |
| D5 | Tester embeds a copy of the engine | Tester imports the factory package | Each bundle must remain usable without the factory. The engine is generic; the checks are per-challenge. |
| D6 | Baseline snapshots via `git archive` | `git worktree`; file copy | No writes to the target's git metadata, exact revision, no binary-through-string issues. Copy fallback for non-git repos. |
| D7 | Tenant fixtures created by the tester | Require a pre-migrated database | The sample baseline cannot bootstrap `public.organizations`; the fixture is setup, not the behaviour under test, and is dropped afterwards. |
| D8 | Disposable DB name guard (`ctf_verify*`) | Trust the caller | Prevents accidental destructive use against a real database. |
| D9 | Mutation check in validation | Trust the tester because it passes | Proves the tester actually detects a broken solution. |
| D10 | Distinctness uses explainable lexical metrics | LLM-judged similarity | Deterministic, reproducible, and honest about its limits. Shared files alone are not flagged as duplicates. |
| D11 | `local-restricted` backend is labelled unsafe | Pretend a temp directory is a sandbox | The prompt forbids false security claims; `--unsafe-local` is explicit and `isolationVerified` stays false. |
| D12 | Honest FC8 status (`PARTIAL`) | Mark every gate green | No isolation was tested; claiming otherwise would be fabrication. |
