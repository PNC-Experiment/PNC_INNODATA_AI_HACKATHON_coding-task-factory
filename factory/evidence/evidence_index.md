# Evidence index

| Artifact | Contents |
|---|---|
| `factory_test_report.md` / `.json` | Test categories, counts, commands, notes |
| `factory_gate_report.md` / `.json` | FC1–FC9 status derived from bundle evidence |
| `challenge_variation_report.md` / `.json` | Pairwise distinctness metrics and verdict |
| `repeatability_report.md` / `.json` | Two-run consistency per challenge |
| `security_verification_report.md` / `.json` | Implemented/tested/unverified security controls |
| `validation_summary.md` / `.json` | Per-challenge baseline/reference/mutation/regression/integrity results |
| `execution_logs/selftest-default.log` | Default factory self-test run |
| `execution_logs/integration-gated.log` | End-to-end validation and repeatability tests |
| `execution_logs/compare.log` | Distinctness run |

Per-challenge raw evidence:
- `generated_challenges/<ID>/validation/baseline-report.json`
- `generated_challenges/<ID>/validation/reference-report.json`
- `generated_challenges/<ID>/validation/regression-report.json`
- `generated_challenges/<ID>/validation/mutation-report.json`
- `generated_challenges/<ID>/validation/final-validation-report.json`
- `generated_challenges/<ID>/validation/REPEATABILITY_REPORT.md`
- `generated_challenges/<ID>/validation/runs/` (raw tester JSON reports and server logs)
- `generated_challenges/<ID>/bundle-manifest.json` (file hashes)

All results above were produced by real executions in this workspace on
2026-12-06; none are simulated.
