# Distinctness Report

Evidence: `evidence/distinctness.json` (pairwise lexical similarity), task patches and tests.

| Task | API | Behavior | Primary tests |
|---|---|---|---|
| Number clamp | `ZodNumber.clamp` | Maps out-of-range parsed numbers into a closed interval after validation | bounds, validation order, immutability |
| String truncate | `ZodString.truncate` | Cuts by Unicode code points and counts a suffix inside the limit | suffix accounting, astral Unicode, bad config |
| Array unique | `ZodArray.unique` | Stable first-occurrence dedupe with optional identity selector | order, key selector, no mutation |
| Date addDays | `ZodDate.addDays` | Immutable exact 24-hour offsets | leap day, rollover, non-mutation |
| Map invert | `ZodMap.invert` | Swaps keys/values; last duplicate value wins | collisions, empty, non-string types |

Pairwise lexical similarity ranges (SequenceMatcher; 0.0–1.0):
- Reference patches: **0.225–0.469**
- Feature tests: **0.119–0.312**
- Patch token Jaccard: **0.204–0.339**

All five tasks necessarily touch `packages/zod/src/v4/classic/schemas.ts`, so shared-file overlap is 1/1 by design. Distinctness is not claimed from file separation: each task changes a different schema family, method name, input type, output type and edge-case contract. Requirement similarity is low; behavioral distinction is demonstrated by separate NOP failures and separate mutation detection.

A superficial task (e.g. renaming a parameter or adding documentation) would produce near-identical patches and mutation survivors. None of the five does.
