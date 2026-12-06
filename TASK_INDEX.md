# Five Official Track 1 Tasks

All tasks use the same baseline: `https://github.com/colinhacks/zod` tag `v4.6.7`, commit `b500a2ee95134f81d74da7911d7378dd2853d042`.

| Task ID | Title | Public API | Feature tests | Regression file |
|---|---|---|---|---|
| ZOD-467-001-number-clamp | Add Range Clamping to Zod Number Schemas | `z.number().clamp(min,max)` | 4 | `number.test.ts` (33 tests) |
| ZOD-467-002-string-truncate | Add Unicode-Aware String Truncation with Suffix Support | `z.string().truncate(maxLength,suffix?)` | 5 | `string.test.ts` (56 tests) |
| ZOD-467-003-array-unique | Add Stable Array Deduplication with Custom Key Selector | `z.array(...).unique({key?})` | 4 | `array.test.ts` (10 tests) |
| ZOD-467-004-date-add-days | Add Immutable Day Arithmetic to Zod Date Schemas | `z.date().addDays(days)` | 4 | `date.test.ts` (5 tests) |
| ZOD-467-005-map-invert | Add Map Key-Value Inversion to Zod Map Schemas | `z.map(k,v).invert()` | 4 | `map.test.ts` (13 tests) |

Local NOP: feature tests 0 passed; P2P all passed. Local Oracle: all F2P and P2P passed. All five mutants detected.
