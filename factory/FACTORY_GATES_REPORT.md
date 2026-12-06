# Factory Gates Report (FC1–FC9)

Generated: 2026-12-06T17:13:10.939Z
Challenges evaluated: 4

| Gate | Name | Status | Evidence |
|---|---|---|---|
| FC1 | Grounded, meaningful task | **VERIFIED** | CTF-2026-001: 3 evidence refs, baseline 45eda35c5a68<br>CTF-2026-002: 2 evidence refs, baseline 45eda35c5a68<br>CTF-2026-003: 3 evidence refs, baseline 45eda35c5a68<br>CTF-2026-004: 2 evidence refs, baseline 45eda35c5a68 |
| FC2 | Meaningful baseline failure | **VERIFIED** | CTF-2026-001: BASELINE_CONFIRMED_ABSENT<br>CTF-2026-002: BASELINE_CONFIRMED_ABSENT<br>CTF-2026-003: BASELINE_CONFIRMED_ABSENT<br>CTF-2026-004: BASELINE_CONFIRMED_ABSENT |
| FC3 | Reference solution passes | **VERIFIED** | CTF-2026-001: UPDATED_FEATURE_VERIFIED<br>CTF-2026-002: UPDATED_FEATURE_VERIFIED<br>CTF-2026-003: UPDATED_FEATURE_VERIFIED<br>CTF-2026-004: UPDATED_FEATURE_VERIFIED |
| FC4 | Regression protection | **VERIFIED** | CTF-2026-001: 3/3<br>CTF-2026-002: 5/5<br>CTF-2026-003: 5/5<br>CTF-2026-004: 3/3 |
| FC5 | Test/task consistency | **VERIFIED** | CTF-2026-001: criteria mapped=true<br>CTF-2026-002: criteria mapped=true<br>CTF-2026-003: criteria mapped=true<br>CTF-2026-004: criteria mapped=true |
| FC6 | Distinctness | **VERIFIED** | reports/challenge_variation.json verdict=DISTINCT flaggedPairs=0 |
| FC7 | Repeatability | **VERIFIED** | CTF-2026-001: runs=[object Object],[object Object] consistent=true<br>CTF-2026-002: runs=[object Object],[object Object] consistent=true<br>CTF-2026-003: runs=[object Object],[object Object] consistent=true<br>CTF-2026-004: runs=[object Object],[object Object] consistent=true |
| FC8 | Safe execution | **PARTIAL** | {"generatedAt":"2026-12-06T00:00:00Z","isolationVerified":false,"sandbox":{"backend":"local-restricted","isolationVerified":false,"description":"No container runtime available. Commands run as the current user in a disposable directory with a hard timeout and a stripped environment. This is a proces |
| FC9 | Traceable evidence | **VERIFIED** | CTF-2026-001: final=true manifest=true<br>CTF-2026-002: final=true manifest=true<br>CTF-2026-003: final=true manifest=true<br>CTF-2026-004: final=true manifest=true |

## Gate details

### FC1 — Grounded, meaningful task

- **Specification:** Task references the actual repository snapshot and existing code, describes a meaningful behavioural change, and is not invented from generic prose (FINAL_PROMPT_2_1 §7.9).
- **Status:** VERIFIED
- **Implementation:** src/task-generation/generate.ts, src/task-generation/catalog.ts, src/intelligence/extract.ts
- **Tests:** tests/unit/generate.test.ts
- **Evidence:** CTF-2026-001: 3 evidence refs, baseline 45eda35c5a68; CTF-2026-002: 2 evidence refs, baseline 45eda35c5a68; CTF-2026-003: 3 evidence refs, baseline 45eda35c5a68; CTF-2026-004: 2 evidence refs, baseline 45eda35c5a68
- **Notes:** Groundedness is checked against the anchor file at generation time (presence of pre-change markers, absence of post-change markers).

### FC2 — Meaningful baseline failure

- **Specification:** Task-specific tests fail on the baseline for the intended behavioural reason, not because the environment is broken.
- **Status:** VERIFIED
- **Implementation:** templates/verification/engine.mjs, src/challenge-validation/pipeline.ts
- **Tests:** tests/integration/validation.test.ts
- **Evidence:** CTF-2026-001: BASELINE_CONFIRMED_ABSENT; CTF-2026-002: BASELINE_CONFIRMED_ABSENT; CTF-2026-003: BASELINE_CONFIRMED_ABSENT; CTF-2026-004: BASELINE_CONFIRMED_ABSENT
- **Notes:** The tester classifies setup errors separately from genuine absence (exit 2 vs 0).

### FC3 — Reference solution passes

- **Specification:** The reference implementation makes all mandatory task tests pass without bypassing application behaviour or altering tests.
- **Status:** VERIFIED
- **Implementation:** templates/verification/engine.mjs, src/challenge-validation/pipeline.ts
- **Tests:** tests/integration/validation.test.ts
- **Evidence:** CTF-2026-001: UPDATED_FEATURE_VERIFIED; CTF-2026-002: UPDATED_FEATURE_VERIFIED; CTF-2026-003: UPDATED_FEATURE_VERIFIED; CTF-2026-004: UPDATED_FEATURE_VERIFIED
- **Notes:** Reference patches are applied to a disposable copy of the baseline; the target repository is never modified.

### FC4 — Regression protection

- **Specification:** Relevant pre-existing regression tests still pass against the reference implementation.
- **Status:** VERIFIED
- **Implementation:** templates/verification/engine.mjs
- **Tests:** tests/integration/validation.test.ts
- **Evidence:** CTF-2026-001: 3/3; CTF-2026-002: 5/5; CTF-2026-003: 5/5; CTF-2026-004: 3/3
- **Notes:** Regression checks are HTTP-level smoke and auth checks on the target, not a full pre-existing suite (the sample baseline has none).

### FC5 — Test/task consistency

- **Specification:** Task requirements and tests agree; tests are not weaker than the stated acceptance criteria.
- **Status:** VERIFIED
- **Implementation:** src/task-generation/schema.ts, templates/verification/engine.mjs
- **Tests:** tests/unit/schema.test.ts
- **Evidence:** CTF-2026-001: criteria mapped=true; CTF-2026-002: criteria mapped=true; CTF-2026-003: criteria mapped=true; CTF-2026-004: criteria mapped=true
- **Notes:** Every acceptance criterion must reference at least one check that exists in the generated tester.

### FC6 — Distinctness

- **Specification:** Different challenges are meaningfully distinct under a documented comparison, not merely reworded.
- **Status:** VERIFIED
- **Implementation:** src/distinctness/compare.ts
- **Tests:** tests/unit/distinctness.test.ts
- **Evidence:** reports/challenge_variation.json verdict=DISTINCT flaggedPairs=0
- **Notes:** Lexical similarity method; semantic comparison not claimed.

### FC7 — Repeatability

- **Specification:** Repeated runs under documented conditions produce valid and reproducible validation outcomes.
- **Status:** VERIFIED
- **Implementation:** src/repeatability/repeat.ts
- **Tests:** tests/integration/repeatability.test.ts
- **Evidence:** CTF-2026-001: runs=[object Object],[object Object] consistent=true; CTF-2026-002: runs=[object Object],[object Object] consistent=true; CTF-2026-003: runs=[object Object],[object Object] consistent=true; CTF-2026-004: runs=[object Object],[object Object] consistent=true
- **Notes:** Validation repeatability is measured; LLM generation repeatability is not claimed.

### FC8 — Safe execution

- **Specification:** Generated code and tests run under a documented isolation model with timeouts and resource limits.
- **Status:** PARTIAL
- **Implementation:** src/sandbox/index.ts, docs/security-and-sandboxing.md
- **Tests:** tests/security/sandbox.test.ts
- **Evidence:** {"generatedAt":"2026-12-06T00:00:00Z","isolationVerified":false,"sandbox":{"backend":"local-restricted","isolationVerified":false,"description":"No container runtime available. Commands run as the current user in a disposable directory with a hard timeout and a stripped environment. This is a proces
- **Notes:** No container runtime is available in this environment; execution is local-restricted with a timeout and stripped credentials, which is not a security boundary.

### FC9 — Traceable evidence

- **Specification:** Results, commands, revisions, environment and limitations are recorded in machine-readable and human-readable form.
- **Status:** VERIFIED
- **Implementation:** src/challenge-validation/bundle.ts, src/challenge-validation/pipeline.ts
- **Tests:** tests/integration/validation.test.ts
- **Evidence:** CTF-2026-001: final=true manifest=true; CTF-2026-002: final=true manifest=true; CTF-2026-003: final=true manifest=true; CTF-2026-004: final=true manifest=true
- **Notes:** Machine-readable JSON plus Markdown summaries per bundle.
