# Repeatability report - CTF-2026-001

**Runs:** 2
**Consistent:** yes

| Run | Baseline | Exit | Reference | Exit | Duration (ms) |
|---:|---|---:|---|---:|---:|
| 1 | BASELINE_CONFIRMED_ABSENT | 0 | UPDATED_FEATURE_VERIFIED | 0 | 3717 |
| 2 | BASELINE_CONFIRMED_ABSENT | 0 | UPDATED_FEATURE_VERIFIED | 0 | 3687 |

## Differences
None observed.

Generation repeatability is not claimed: the deterministic catalog produces identical challenge specifications, but the LLM-assisted path is not exercised in this environment.