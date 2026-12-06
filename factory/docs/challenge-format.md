# Challenge format

## Versioning

- `schemaVersion` of the challenge object: `"1.0"`.
- JSON Schema: `schemas/challenge.schema.json` (draft 2020-12).
- Runtime validator: `src/task-generation/schema.ts` (no external dependency).
- Tester report schema: `ctf-verifier-v1`; tester manifest schema:
  `ctf-verification-manifest-v1`; bundle manifest: `bundle-manifest.json`.

## Required top-level fields

`taskId` (`CTF-YYYY-NNN`), `schemaVersion`, `title`, `description`, `category`,
`difficulty` (`easy|medium|hard`), `tags`, `createdAt`, `repository`,
`requirements`, `acceptanceCriteria`, `scope`, `edgeCases`, `environment`,
`setupInstructions`, `executionInstructions`, `referenceSolution`, `tests`,
`changeSpecificTester`, `validation`, `distinctness`, `repeatability`,
`provenance`, `limitations`.

## Acceptance criteria

Each criterion has a stable id (`AC1`, ...), a description, expected behaviour,
a verification method and at least one tester check id. The tester checks are
the executable form of the criterion; `tests/test-manifest.json` records the
mapping.

## Tester contract

```
node tester/verify.mjs --target <repo> --expect absent|present \
     --db-url <postgres-url> [--report-dir <dir>] [--allow-non-disposable-db]
```

| Status | Meaning |
|---|---|
| `BASELINE_CONFIRMED_ABSENT` | Every acceptance check fails behaviourally on the baseline |
| `BASELINE_PARTIAL` | Some acceptance checks already pass on the baseline |
| `BASELINE_ALREADY_SATISFIES` | All acceptance checks pass on the baseline |
| `UPDATED_FEATURE_VERIFIED` | All mandatory checks pass on the target |
| `UPDATED_FEATURE_FAILED` | At least one mandatory check failed |
| `FEATURE_NOT_PRESENT` | All acceptance checks failed on a `present` run |
| `INCONCLUSIVE` | Setup/dependency/server/timeout problem |
| `TESTER_ERROR` | Invalid arguments or target |

Exit codes: `0` expectation verified, `1` expectation not met, `2` inconclusive,
`3` misuse.

## Bundle layout

```
<CHALLENGE>/
├── challenge/         task.json, TASK.md, requirements.md
├── reference/         solution.patch, solution-manifest.json, README.md
├── tests/             test-manifest.json, run-tests.mjs, acceptance/
├── tester/            verify.mjs, engine.mjs, checks.mjs, README.md,
│                      verification-manifest.json, reports/
├── validation/        baseline/reference/regression/mutation/final reports,
│                      repeatability, runs/
├── provenance/        seed.json, repository-intelligence.json
└── bundle-manifest.json
```

`solution.patch` is a unified diff applied with `git apply` to a copy of the
baseline. It is validated for path traversal, absolute paths, allowed scope and
protected paths before application.
