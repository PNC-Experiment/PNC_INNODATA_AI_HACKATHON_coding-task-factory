# Distinctness Report

Every task is generated from a separate catalog template and exercises a different public API.

## Summary

- Tasks: 5
- Families: array, date, map, number, string (5)
- Unique public APIs: 5
- All pairs distinct: True
- Max patch token overlap: 0.4667
- Max feature-test token overlap: 0.3684
- Status: **PASS**

## Pairwise matrix

| Task A | Task B | Families | API overlap | Patch overlap | Test overlap | Distinct |
|---|---|---|---|---|---|---|
| ZOD-467-001-number-clamp | ZOD-467-002-string-truncate | number, string | 0.1111 | 0.4342 | 0.3684 | yes |
| ZOD-467-001-number-clamp | ZOD-467-003-array-unique | number, array | 0.125 | 0.3488 | 0.3247 | yes |
| ZOD-467-001-number-clamp | ZOD-467-004-date-add-days | number, date | 0.125 | 0.4667 | 0.3625 | yes |
| ZOD-467-001-number-clamp | ZOD-467-005-map-invert | number, map | 0.1429 | 0.3544 | 0.3056 | yes |
| ZOD-467-002-string-truncate | ZOD-467-003-array-unique | string, array | 0.125 | 0.369 | 0.2609 | yes |
| ZOD-467-002-string-truncate | ZOD-467-004-date-add-days | string, date | 0.125 | 0.3625 | 0.3226 | yes |
| ZOD-467-002-string-truncate | ZOD-467-005-map-invert | string, map | 0.1429 | 0.2771 | 0.2857 | yes |
| ZOD-467-003-array-unique | ZOD-467-004-date-add-days | array, date | 0.1429 | 0.2889 | 0.2737 | yes |
| ZOD-467-003-array-unique | ZOD-467-005-map-invert | array, map | 0.1667 | 0.3614 | 0.3418 | yes |
| ZOD-467-004-date-add-days | ZOD-467-005-map-invert | date, map | 0.1667 | 0.3718 | 0.2841 | yes |
