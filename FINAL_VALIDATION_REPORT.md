# Final Validation Report

## Pipeline

- Pipeline version: `1.1.0`
- Baseline: `https://github.com/colinhacks/zod` tag `v4.6.7` commit `b500a2ee95134f81d74da7911d7378dd2853d042`
- Baseline archive SHA-256: `458f0334064e952270939b5fb6248214e5bc099af634f8c43134aa3a2cd0ab83`
- Templates in catalog: 9 across 6 families
- Tasks generated: 5

## Task results

| Task | Local contract | Harbor CI | F2P | P2P |
|---|---|---|---|---|
| ZOD-467-001-number-clamp | pass | not run | 4 | 33 |
| ZOD-467-002-string-truncate | pass | not run | 5 | 56 |
| ZOD-467-003-array-unique | pass | not run | 5 | 10 |
| ZOD-467-004-date-add-days | pass | not run | 5 | 5 |
| ZOD-467-005-map-invert | pass | not run | 4 | 13 |

## Automated checks

- Structure: **pass**
- Distinctness: **pass**
- Repeatability: **pass**
- Real Harbor (CI): **not run**

## Evidence

- `evidence/harbor-local/summary.json`: NOP=0.0, Oracle=1.0, mutation detected, regression-test tamper restored
- `evidence/harbor-ci/summary.json`: real Harbor 0.25 NOP/Oracle results from GitHub Actions (when available)
- `evidence/distinctness.json`: pairwise API/patch/test overlap
- `evidence/repeatability.json`: byte-level generation comparison
- `evidence/structure.json`: package and schema checks
- GitHub Actions artifacts: real Harbor NOP/Oracle runs per task
