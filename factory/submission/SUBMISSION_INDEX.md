# Submission index

**Coding Task Factory** — Innodata AI Hackathon 2026, Challenge 01.

## Start here

1. `README.md` — what it does, install, configure, use.
2. `FINAL_SUBMISSION_REPORT.md` — results, evidence, limitations, readiness.
3. `DEMO_SCRIPT.md` + `scripts/demo.sh` — reproducible end-to-end demo.
4. `docs/architecture.md` and `docs/pipeline.md` — how it works.

## Proof

| Claim | Where to look |
|---|---|
| Four challenges generated from a real repository | `generated_challenges/CTF-2026-001…004/challenge/` |
| Each has a reference implementation | `generated_challenges/<ID>/reference/solution.patch` |
| Each has an independent tester | `generated_challenges/<ID>/tester/verify.mjs` |
| Baseline fails, reference passes, mutation detected | `evidence/validation_summary.md` |
| Challenges are distinct | `evidence/challenge_variation_report.md` |
| Validation is repeatable | `evidence/repeatability_report.md` |
| Factory tests pass | `evidence/factory_test_report.md` |
| FC1–FC9 gates | `evidence/factory_gate_report.md` |
| Security posture and limits | `evidence/security_verification_report.md` |

## Archive

`coding-task-factory-submission.tar.gz` contains this complete project
(source, seeds, tests, docs, generated challenges, evidence and reports) without
node_modules or temporary work directories.

## Honest limitations

- No container runtime was available: execution is local-restricted, not a
  security sandbox (FC8 PARTIAL).
- The LLM adapter is implemented but was not run against a live model.
- Distinctness is lexical.
See `docs/limitations.md`.
