# Coding Task Factory

A reusable system that **creates, tests and validates realistic coding challenges**
from an existing codebase, for evaluating AI coding capabilities.

It was built for the Innodata AI Hackathon 2026, Challenge 01, on top of the
workspace's existing preparation material (`FINAL_PROMPT_2_1.md` §6–§7, the
SmartNFC sample repository, and the intelligence pack).

---

## 1. What the factory does

Given a local repository, the factory:

1. **Ingests** it: git state, file inventory, languages, frameworks, entry points,
   tests, build/test commands, sensitive files, and a content-addressed snapshot
   fingerprint.
2. **Understands** it: modules, routes, tables, exported symbols, and risk flags,
   each traceable to a file and line.
3. **Discovers** candidate challenges from a repository-grounded catalog,
   rejecting candidates whose anchor code is missing or whose feature is already
   implemented.
4. **Generates** a complete challenge bundle: task statement, machine-readable
   spec, requirements, acceptance criteria, reference patch, independent
   change-specific tester, verification manifest, provenance and limitations.
5. **Validates** each challenge by executing a ten-step pipeline: baseline
   absence, reference success, regression protection, test integrity, meaningful
   behavioural change, and a mutation check proving the tester detects a broken
   solution.
6. **Measures distinctness** across challenges and demonstrates **repeatability**
   by re-running validation.

## 2. The problem it solves

Evaluating an AI coding agent requires tasks that are *grounded* (they refer to
real code), *solvable* (a reference solution exists), *correctly tested* (the
tests fail before and pass after, for the right reason), and *resistant to
cheating* (tests can't be weakened). Hand-written benchmarks go stale and are
easy to game. The factory produces each challenge together with its own
independent tester and machine-readable evidence, so a candidate's submission can
be scored without trusting the candidate.

## 3. Architecture

```
CLI (src/cli) ──> repository ingestion ──> intelligence extraction
      │                                         │
      │                                         v
      │                              candidate discovery (seeds)
      │                                         │
      │                                         v
      │                              challenge generation ──> tester generation
      │                                         │                    │
      v                                         v                    v
   reports <── distinctness / repeatability <── validation pipeline (baseline,
                                              reference, regression, integrity,
                                              mutation)
```

- **Zero runtime dependencies** (Node 22 built-ins only). Node 22 runs the
  TypeScript sources directly via native type stripping, so there is no build
  step and no `node_modules` for the factory itself.
- **Provider-independent AI layer** (`src/providers`): an OpenAI-compatible
  adapter plus a fixture provider. The factory works without any AI provider;
  AI-assisted review is opt-in (`--ai-review`).
- **Schema-driven challenges**: `schemas/challenge.schema.json` plus a
  dependency-free runtime validator.

Full detail: [`docs/architecture.md`](docs/architecture.md).

## 4. Install

Prerequisites: Node.js **22.18+** (22.23.5 verified) and a PostgreSQL server for
validation (PostgreSQL 17.12 verified).

```bash
cd coding-task-factory
# Nothing to install: no runtime dependencies.
node bin/ctf.js --help
# Optional: link the CLI
npm link        # or: alias ctf="node $PWD/bin/ctf.js"
```

## 5. Configure the AI provider

The factory is provider-independent and works offline:

```bash
export LLM_BASE_URL=https://your-endpoint/v1   # OpenAI-compatible
export LLM_API_KEY=...
export LLM_MODEL=...
# optional: export LLM_PROVIDER=openai-compatible
```

For deterministic tests/demos, use `LLM_PROVIDER=fixture` with fixtures in
`tests/fixtures/llm/`. Without configuration, generation uses the deterministic
catalog and records `generationMode: "deterministic-catalog"`. Fixture output is
always labelled `simulated: true`; it is never presented as a live model result.

## 6. Inspect a repository

```bash
CTF_TARGET_REPO=/path/to/repo
node bin/ctf.js inspect --repo "$CTF_TARGET_REPO" --with-files
# writes reports/inspect-latest.json (plus a timestamped copy)
```

## 7. Generate challenges

```bash
node bin/ctf.js generate --repo "$CTF_TARGET_REPO" --count 4
# -> generated_challenges/CTF-2026-001..004/
```

Each bundle contains `challenge/`, `reference/`, `tests/`, `tester/`,
`validation/`, `provenance/` and `bundle-manifest.json`.

## 8. Execute validation

A disposable database is required (its name must start with `ctf_verify`):

```bash
node -e "import('postgres').then(async ({default:p})=>{const s=p('postgres://postgres@127.0.0.1:5432/postgres');const r=await s\`SELECT 1 FROM pg_database WHERE datname='ctf_verify_1'\`;if(!r.length)await s\`CREATE DATABASE ctf_verify_1\`;await s.end()})" # if missing

node bin/ctf.js validate \
  --challenge generated_challenges/CTF-2026-001 \
  --repo "$CTF_TARGET_REPO" \
  --db-url postgres://postgres@127.0.0.1:5432/ctf_verify_1 \
  --unsafe-local      # only because no container runtime is available here
```

With a container runtime, `--unsafe-local` is not needed. See
[`docs/security-and-sandboxing.md`](docs/security-and-sandboxing.md).

## 9. Run a standalone tester

Every bundle's tester is independently runnable:

```bash
node generated_challenges/CTF-2026-001/tester/verify.mjs \
  --target /path/to/repo --expect absent \
  --db-url postgres://postgres@127.0.0.1:5432/ctf_verify_1

node generated_challenges/CTF-2026-001/tester/verify.mjs \
  --target /path/to/repo --expect present \
  --db-url postgres://postgres@127.0.0.1:5432/ctf_verify_1
```

Exit codes: `0` expectation verified, `1` expectation not met, `2` inconclusive,
`3` misuse.

## 10. Evaluate an AI coding solution

```bash
node bin/ctf.js evaluate \
  --challenge generated_challenges/CTF-2026-001 \
  --candidate /path/to/agent-submission \
  --db-url postgres://postgres@127.0.0.1:5432/ctf_verify_1 \
  --unsafe-local   # or run inside a real sandbox
```

This runs the challenge-specific tester against the candidate repository and
writes `validation/evaluation-*/evaluation-report.json`.

## 11. Reproduce the demo

See [`DEMO_SCRIPT.md`](DEMO_SCRIPT.md) or run:

```bash
./scripts/demo.sh /path/to/target-repo postgres://postgres@127.0.0.1:5432/ctf_verify_1
```

It inspects, generates four challenges, validates them, compares distinctness and
repeats validation.

## 12. Limitations

- No container runtime is available in the development environment, so code
  execution is **local-restricted**, not a security sandbox
  (`--unsafe-local` is required).
- Challenge generation uses a curated, repository-grounded catalog in offline
  mode. The LLM adapter exists but was not exercised against a live model here.
- The sample repository's baseline has no pre-existing test suite, so
  "regression" checks are HTTP smoke/auth checks rather than the project's own
  tests.
- Distinctness uses explainable lexical similarity; semantic comparison is not
  claimed.

Full list: [`docs/limitations.md`](docs/limitations.md).
