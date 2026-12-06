# Validation summary - CTF-2026-004

**Verdict:** VALIDATED

| Stage | Status | Exit | Summary |
|---|---|---:|---|
| Baseline (absent) | BASELINE_CONFIRMED_ABSENT | 0 | {"acceptance":{"passed":0,"total":6},"edge":{"passed":0,"total":1},"regression":{"passed":3,"total":3},"security":{"passed":2,"total":2}} |
| Reference (present) | UPDATED_FEATURE_VERIFIED | 0 | {"acceptance":{"passed":6,"total":6},"edge":{"passed":1,"total":1},"regression":{"passed":3,"total":3},"security":{"passed":2,"total":2}} |
| Mutation (present, expected failure) | UPDATED_FEATURE_FAILED | 1 | {"acceptance":{"passed":2,"total":6},"edge":{"passed":1,"total":1},"regression":{"passed":3,"total":3},"security":{"passed":2,"total":2}} |

- Regression: 3/3
- Test integrity: PASS
- Meaningful change: baseline 0/6; reference 6/6
- Patch policy: 2 file(s) in scope
