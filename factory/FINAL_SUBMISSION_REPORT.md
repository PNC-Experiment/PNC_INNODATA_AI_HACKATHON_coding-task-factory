# Final submission report

**Project:** Coding Task Factory
**Event:** Innodata AI Hackathon 2026 — Challenge 01
**Date:** 2026-12-06

---

## 1. Executive summary

A working Coding Task Factory was built as a zero-dependency Node.js/TypeScript
CLI. Given an existing repository, it ingests and understands the codebase,
generates repository-grounded coding challenges with reference implementations
and independent change-specific testers, validates each challenge by executing a
ten-step pipeline (baseline absence → reference success → regression → test
integrity → meaningful change → mutation detection), measures challenge
distinctness, and demonstrates validation repeatability.

Four challenges were generated from the SmartNFC attendance sample repository
and all four were validated. The tester for each challenge is standalone and can
be used to score an external AI candidate. The one material limitation is
sandboxing: no container runtime exists in this environment, so code execution is
local-restricted with timeouts and stripped credentials, and isolation is
honestly reported as unverified.

## 2. Final architecture

CLI (`src/cli/main.ts`) over these modules:

- **repository/** ingestion: git state, file inventory with exclusions, language
  and framework detection, commands, sensitive-file detection (names only),
  content-addressed snapshot fingerprint.
- **intelligence/** extraction of modules, routes, tables, exported symbols and
  risk flags with file/line provenance.
- **task-generation/** seed catalog, grounding checks, schema validation, bundle
  rendering.
- **change-specific-tester/** per-challenge tester generation (shared engine,
  unique checks, README, verification manifest).
- **challenge-validation/** the ten-step pipeline plus mutation verification.
- **distinctness/** pairwise file/requirement/test/patch similarity.
- **repeatability/** repeated runs and consistency comparison.
- **sandbox/** Docker when available, otherwise labelled local-restricted.
- **providers/** OpenAI-compatible adapter and deterministic fixture provider.
- **reporting/** FC1–FC9 gate report.

Architecture diagrams and module tables: `docs/architecture.md`.

## 3. Implemented capabilities

| Capability | Status | Evidence |
|---|---|---|
| CLI with 10 commands | IMPLEMENTED, TESTED | `tests/integration/cli.test.ts`; `ctf --help` |
| Repository ingestion + fingerprint | IMPLEMENTED, TESTED | `tests/unit/repository.test.ts` |
| Secret detection (name-only) | IMPLEMENTED, TESTED | `tests/unit/repository.test.ts` |
| Intelligence extraction | IMPLEMENTED, TESTED | `reports/inspect-latest.json`; route/table counts |
| Grounded candidate discovery | IMPLEMENTED, TESTED | `tests/unit/generate.test.ts` (grounded/rejected cases) |
| Challenge generation + schema | IMPLEMENTED, TESTED | 4 bundles; `tests/unit/schema.test.ts` |
| Reference patch with path policy | IMPLEMENTED, TESTED | `tests/unit/patch.test.ts`; validation reports |
| Independent change-specific testers | IMPLEMENTED, VERIFIED | 4 testers; reports |
| Baseline absence validation | IMPLEMENTED, VERIFIED | 4/4 `BASELINE_CONFIRMED_ABSENT` |
| Reference success validation | IMPLEMENTED, VERIFIED | 4/4 `UPDATED_FEATURE_VERIFIED` |
| Regression checks | IMPLEMENTED, VERIFIED | 3–5 per challenge passed |
| Test-integrity checks | IMPLEMENTED, VERIFIED | hash verification per validation |
| Meaningful-change check | IMPLEMENTED, VERIFIED | baseline 0/N → reference N/N |
| Mutation sensitivity | IMPLEMENTED, VERIFIED | 4/4 rejected |
| Distinctness engine | IMPLEMENTED, VERIFIED | `DISTINCT`, no flagged pairs |
| Repeatability | IMPLEMENTED, VERIFIED | 2 runs per challenge, identical outcomes |
| Provider abstraction + fixture | IMPLEMENTED, TESTED | `tests/unit/providers.test.ts` |
| Live LLM call | IMPLEMENTED, UNVERIFIED | No credentials in this environment |
| Sandbox isolation | PARTIAL | local-restricted only; `isolationVerified=false` |
| FC1–FC9 gates | IMPLEMENTED, PARTIAL | 8 VERIFIED, FC8 PARTIAL |

## 4. Generated challenges

All target the SmartNFC sample at baseline
`45eda35c5a68ee3d33917479d6da7f30c3b6c28f`.

| ID | Title | Area | Reference | Tester | Baseline | Updated | Regression |
|---|---|---|---|---|---|---|---|
| CTF-2026-001 | Derive terminal liveness from heartbeat freshness | admin terminals API | provided, verified | 14 checks | absent confirmed | verified (7 acceptance, 2 edge, 2 security, 3 regression) | 3/3 |
| CTF-2026-002 | Harden leave review decisions | leave review API | provided, verified | 11 checks | absent confirmed | verified (3 acceptance, 1 edge, 2 security, 5 regression) | 5/5 |
| CTF-2026-003 | Neutralise spreadsheet formula injection in exports | admin export | provided, verified | 12 checks | absent confirmed | verified (5 acceptance, 2 security, 5 regression) | 5/5 |
| CTF-2026-004 | Student roster search and bounded pagination | admin students API | provided, verified | 12 checks | absent confirmed | verified (6 acceptance, 1 edge, 2 security, 3 regression) | 3/3 |

Each bundle contains `challenge/`, `reference/`, `tests/`, `tester/`,
`validation/`, `provenance/` and `bundle-manifest.json`. Requirements summaries
are in each `challenge/TASK.md`.

## 5. Variation

Pairwise comparison of four challenges (`reports/CHALLENGE_VARIATION_REPORT.md`):

- Requirement similarity 0.15–0.22; patch similarity 0.10–0.21; test similarity
  0.11–0.19.
- No flagged pairs; verdict **DISTINCT**.
- File overlap of 1.0 between CTF-2026-001 and CTF-2026-004 is reported but not
  treated as duplication: both legitimately extend the same large admin module
  while their requirements and patches differ.
- Method is lexical and explainable; semantic similarity is not claimed.

## 6. Repeatability

Two full runs (baseline + reference) per challenge, each from fresh copies:

| Challenge | Runs | Consistent | Baseline | Reference |
|---|---:|---|---|---|
| CTF-2026-001 | 2 | yes | BASELINE_CONFIRMED_ABSENT | UPDATED_FEATURE_VERIFIED |
| CTF-2026-002 | 2 | yes | BASELINE_CONFIRMED_ABSENT | UPDATED_FEATURE_VERIFIED |
| CTF-2026-003 | 2 | yes | BASELINE_CONFIRMED_ABSENT | UPDATED_FEATURE_VERIFIED |
| CTF-2026-004 | 2 | yes | BASELINE_CONFIRMED_ABSENT | UPDATED_FEATURE_VERIFIED |

Generation repeatability for stochastic LLM output is not claimed.

## 7. Security

- Implemented: credential stripping, patch path policy, disposable copies,
  disposable-DB guard, sensitive-file name-only detection, explicit
  `--unsafe-local` for untrusted candidates, timeouts.
- Tested: credential stripping in a real child process, refusal of local
  execution without the flag, patch traversal/protected-path rejection, sandbox
  detection honesty.
- Unverified: filesystem/network/kernel isolation and resource limits, because
  no container runtime is available. The local backend is explicitly **not** a
  security sandbox. See `docs/security-and-sandboxing.md` and
  `evidence/security_verification_report.{md,json}`.

## 8. Test results

| Test category | Total | Passed | Failed | Skipped |
|---|---:|---:|---:|---:|
| Unit tests | 25 | 25 | 0 | 0 |
| Security tests | 4 | 4 | 0 | 0 |
| Integration (CLI) | 3 | 3 | 0 | 0 |
| Integration (gated validation + repeatability) | 2 | 2 | 0 | 0 |

Commands: `node bin/ctf.js selftest`; gated run with `CTF_TARGET_REPO` and
`CTF_DB_URL` set. Logs: `evidence/execution_logs/`.

Challenge-level results: 4/4 validated; mutation 4/4 rejected;
`evidence/validation_summary.md`.

## 9. Final deliverable locations

| Deliverable | Path |
|---|---|
| Factory source | `coding-task-factory/src/` |
| CLI | `coding-task-factory/bin/ctf.js` |
| README | `coding-task-factory/README.md` |
| Generated challenges | `coding-task-factory/generated_challenges/CTF-2026-001…004/` |
| Independent testers | `generated_challenges/<ID>/tester/verify.mjs` |
| Validation reports | `generated_challenges/<ID>/validation/` |
| Variation report | `coding-task-factory/reports/CHALLENGE_VARIATION_REPORT.md` |
| Gate report | `coding-task-factory/FACTORY_GATES_REPORT.md` |
| Evidence package | `coding-task-factory/evidence/` |
| Demo | `coding-task-factory/DEMO_SCRIPT.md`, `scripts/demo.sh` |
| Submission archive | `submission/coding-task-factory-submission.tar.gz` |

## 10. Outstanding limitations

- Sandbox isolation is unverified (no container runtime); FC8 is PARTIAL.
- The live LLM provider is implemented but not exercised; offline generation
  uses the curated grounded catalog.
- Regression protection is HTTP-level (the sample baseline has no test suite).
- Distinctness is lexical.
- The tester cannot prove the absence of unknown bugs.
- Two integration tests require an external database and were run manually
  (recorded), not inside the default self-test.

## 11. Hackathon readiness

| Criterion | Weight | Evidence-based assessment |
|---|---:|---|
| Working Implementation | 25% | Strong: runnable CLI, 4 bundles, executed validation. Limitation: sandbox not verified. |
| Accuracy & Validation | 25% | Strong: baseline absence, reference success, regression, integrity, mutation, repeatability, machine-readable reports. |
| Meaningful Variation | 20% | Demonstrated with four challenges and measured pairwise distinctness; lexical method only. |
| Originality & Engineering | 15% | Change-specific standalone testers, three-layer separation, grounding checks, honest status discipline. |
| Practical Impact & Clarity | 15% | Clear CLI and docs; a short demo is provided. |

No judging score is claimed or guaranteed.
