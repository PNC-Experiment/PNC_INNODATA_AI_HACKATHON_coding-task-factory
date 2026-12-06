# Repeatability report - CTF-2026-003

**Runs:** 2
**Consistent:** yes

| Run | Baseline | Exit | Reference | Exit | Duration (ms) |
|---:|---|---:|---|---:|---:|
| 1 | BASELINE_CONFIRMED_ABSENT | 0 | UPDATED_FEATURE_VERIFIED | 0 | 4941 |
| 2 | BASELINE_CONFIRMED_ABSENT | 0 | UPDATED_FEATURE_VERIFIED | 0 | 4939 |

## Differences
None observed.

Generation repeatability is not claimed: the deterministic catalog produces identical challenge specifications, but the LLM-assisted path is not exercised in this environment.