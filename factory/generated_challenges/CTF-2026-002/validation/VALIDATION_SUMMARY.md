# Validation summary - CTF-2026-002

**Verdict:** VALIDATED

| Stage | Status | Exit | Summary |
|---|---|---:|---|
| Baseline (absent) | BASELINE_CONFIRMED_ABSENT | 0 | {"acceptance":{"passed":0,"total":3},"edge":{"passed":1,"total":1},"regression":{"passed":5,"total":5},"security":{"passed":2,"total":2}} |
| Reference (present) | UPDATED_FEATURE_VERIFIED | 0 | {"acceptance":{"passed":3,"total":3},"edge":{"passed":1,"total":1},"regression":{"passed":5,"total":5},"security":{"passed":2,"total":2}} |
| Mutation (present, expected failure) | UPDATED_FEATURE_FAILED | 1 | {"acceptance":{"passed":2,"total":3},"edge":{"passed":1,"total":1},"regression":{"passed":5,"total":5},"security":{"passed":2,"total":2}} |

- Regression: 5/5
- Test integrity: PASS
- Meaningful change: baseline 0/3; reference 3/3
- Patch policy: 1 file(s) in scope
