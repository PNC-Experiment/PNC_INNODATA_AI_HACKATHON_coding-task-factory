# Repeatability report - CTF-2026-002

**Runs:** 2
**Consistent:** yes

| Run | Baseline | Exit | Reference | Exit | Duration (ms) |
|---:|---|---:|---|---:|---:|
| 1 | BASELINE_CONFIRMED_ABSENT | 0 | UPDATED_FEATURE_VERIFIED | 0 | 3775 |
| 2 | BASELINE_CONFIRMED_ABSENT | 0 | UPDATED_FEATURE_VERIFIED | 0 | 3711 |

## Differences
None observed.

Generation repeatability is not claimed: the deterministic catalog produces identical challenge specifications, but the LLM-assisted path is not exercised in this environment.