# Pipeline

## 1. Ingestion

`ctf inspect --repo <path>`:

1. Resolve and validate the path.
2. Read git state (`HEAD`, branch, dirty files) while ignoring generated
   directories.
3. Walk the tree, excluding dependency/build/cache directories
   (`node_modules`, `.git`, `dist`, `build`, `coverage`, `.venv`, `__pycache__`,
   `pgdata`, ...). Project-authored files in unusual directories are kept.
4. Detect languages by extension, frameworks from `package.json`, entry points,
   test files, build systems and available commands.
5. Detect sensitive files by name (values never read).
6. Compute a snapshot fingerprint: SHA-256 over the sorted list of
   `path \0 file-sha256` for all non-binary, non-sensitive files.

## 2. Intelligence

`src/intelligence/extract.ts` extracts, with provenance:

- modules and their sizes/descriptions;
- HTTP routes (`router.get('/x', ...)`, `app.post(...)`);
- tables (`CREATE TABLE ...`);
- exported functions/constants and classes;
- import edges;
- risk flags: sensitive files present, routes without obviously associated
  tests.

## 3. Candidate discovery and grounding

Seeds live in `seeds/challenges/<TASK_ID>/` (`seed.json`, `checks.mjs`,
`solution.patch`). A seed is accepted only if:

- its anchor file exists in the target;
- every `anchor.mustContain` marker is present (the pre-change code exists);
- every `anchor.mustNotContain` marker is absent (the feature is not already
  implemented);
- every evidence file exists.

Rejected seeds are reported with reasons.

## 4. Challenge generation

For each accepted seed the factory builds a `Challenge` object (schema
`schemas/challenge.schema.json`), validates it, and writes:

```
generated_challenges/<TASK_ID>/
├── challenge/{TASK.md, task.json, requirements.md}
├── reference/{solution.patch, solution-manifest.json, README.md}
├── tests/{acceptance/README.md, test-manifest.json, run-tests.mjs}
├── tester/{verify.mjs, engine.mjs, checks.mjs, README.md,
│           verification-manifest.json, reports/}
├── validation/
├── provenance/{seed.json, repository-intelligence.json}
└── bundle-manifest.json
```

The same requirements appear in the human-readable `TASK.md` and the
machine-readable `task.json`; both are generated from one seed, not duplicated by
hand.

## 5. Validation (ten steps)

`ctf validate --challenge <dir> --repo <path> --db-url <url>`:

| Step | Action | Evidence |
|---:|---|---|
| 1 | Create baseline snapshot from the recorded revision (`git archive`, or a copy) | snapshot dir, target revision in report |
| 2 | Run the challenge tester on the baseline (`--expect absent`) | `validation/baseline-report.json` |
| 3 | Confirm meaningful failure (all acceptance checks fail behaviourally; setup errors are separate) | tester status `BASELINE_CONFIRMED_ABSENT` |
| 4 | Apply the reference patch to an isolated copy | patch policy result, `git apply` output |
| 5 | Run the same frozen tester on the reference (`--expect present`) | `validation/reference-report.json` |
| 6 | Confirm all mandatory acceptance checks pass | `UPDATED_FEATURE_VERIFIED` |
| 7 | Regression checks | `validation/regression-report.json` |
| 8 | Test integrity: tester/test hashes unchanged, patch touches no protected path | `task.json.validation.testIntegrityResult` |
| 9 | Meaningful change: baseline 0/N acceptance → reference N/N, source files touched | `task.json.validation.meaningfulChangeResult` |
| 10 | Record everything | `validation/final-validation-report.json`, `VALIDATION_SUMMARY.md`, bundle manifest |

A mutation run additionally corrupts one required behaviour in the reference copy;
the tester must reject it (`UPDATED_FEATURE_FAILED` or `FEATURE_NOT_PRESENT`).

## 6. Distinctness

`ctf compare --batch generated_challenges` computes pairwise:

- file Jaccard (affected modules + patch paths);
- requirement similarity (token Jaccard over description, requirements,
  acceptance criteria);
- test similarity (check names);
- patch similarity (added lines).

Exact patch/text equality is reported as a duplicate. Flag rule: requirement
similarity ≥ 0.6 or patch similarity ≥ 0.5.

## 7. Repeatability

`ctf repeat --challenge <dir> --repo <path> --db-url <url> --runs 2` runs the
tester in both modes against fresh baseline/reference copies and compares
statuses and per-check outcomes. Generation repeatability is not claimed for
LLM-driven runs.
