# Validation summary - CTF-2026-001

**Verdict:** VALIDATED

| Stage | Status | Exit | Summary |
|---|---|---:|---|
| Baseline (absent) | BASELINE_CONFIRMED_ABSENT | 0 | {"acceptance":{"passed":0,"total":7},"edge":{"passed":0,"total":2},"security":{"passed":2,"total":2},"regression":{"passed":3,"total":3}} |
| Reference (present) | UPDATED_FEATURE_VERIFIED | 0 | {"acceptance":{"passed":7,"total":7},"edge":{"passed":2,"total":2},"security":{"passed":2,"total":2},"regression":{"passed":3,"total":3}} |
| Mutation (present, expected failure) | UPDATED_FEATURE_FAILED | 1 | {"acceptance":{"passed":4,"total":7},"edge":{"passed":2,"total":2},"security":{"passed":2,"total":2},"regression":{"passed":3,"total":3}} |

- Regression: 3/3
- Test integrity: PASS
- Meaningful change: baseline 0/7; reference 7/7
- Patch policy: 2 file(s) in scope
