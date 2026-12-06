# Work log

Chronological record of this implementation session (2026-12-06).

## Phase 0 — Takeover

- Read the audit package in `../workspace_audit/`.
- Verified the environment: Node 22.23.5 runs TypeScript natively; PostgreSQL 17.12
  restartable from `Sample_RUN_1/tools`; no Docker/Podman/bubblewrap; git and patch present.
- Inspected the sample app code (admin service/chief, leave service/chief, middleware,
  migrations, export path) to choose challenge areas.
- Confirmed no existing factory implementation in the workspace.

## Phase 1 — Architecture

- Chose CLI-first, zero-dependency TypeScript executed by Node type stripping.
- Designed the three test layers, the tester contract (absent/present, exit codes),
  the ten-step validation, mutation check, distinctness metrics and repeatability.
- Written: `docs/architecture.md`, `docs/pipeline.md`, `docs/challenge-format.md`,
  `docs/validation-methodology.md`, `docs/design-decisions.md`.

## Phase 2 — Core infrastructure

- Created `coding-task-factory/` with CLI, error/exit-code contract, logger, fs/hash/json
  utilities, process runner with timeouts.
- Implemented repository discovery, inventory, fingerprinting and secret detection.
- Implemented intelligence extraction (modules, routes, tables, symbols, risk flags).
- Implemented sandbox detection and credential stripping.
- Implemented provider layer (OpenAI-compatible + fixture).

## Phases 4–6 — Generation, reference solutions, testers, validation

- Authored four challenge seeds with reference patches and challenge-specific checks.
- Implemented challenge schema + runtime validation, bundle rendering and tester generation.
- Implemented the validation pipeline (baseline, reference, regression, integrity,
  meaningful change, mutation) and bundle manifest refresh.
- Implemented repeatability and distinctness.
- Implemented FC1–FC9 gate reporting.

## Challenge development

- Implemented and manually validated each reference solution in scratch copies of the
  baseline (`git archive 45eda35`):
  - CTF-2026-001 terminal liveness;
  - CTF-2026-002 leave review integrity;
  - CTF-2026-003 export formula-injection hardening;
  - CTF-2026-004 student roster search/pagination.
- Each baseline run confirmed absence; each reference run verified; each mutation rejected.

## Issues found and fixed during the session

1. Engine seeding ran before tenant drift migrations → added an authenticated warm-up request.
2. Baseline registration requires the legacy `id` column of `public.organizations` →
   the tester fixture now provides both `id` and `org_id`.
3. Formula-injection check initially compared against a non-existent `name` property → fixed.
4. XLSX numeric assertion initially used a NUMERIC column returned as string → switched to an INT column.
5. Mutation verdict accepted only `UPDATED_FEATURE_FAILED` → now also accepts `FEATURE_NOT_PRESENT` (both are exit 1 detections).
6. Patch path extraction missed standalone `---/+++` headers → rewritten with hunk tracking.
7. Gate command read a non-existent `report.json` field → fixed.
8. Gated integration tests interfered when run concurrently on one database → documented and serialized with `--test-concurrency=1`.

## Phase 11 — Evidence and packaging

- Validated all four challenges, ran repeatability twice per challenge, compared variation,
  generated FC gates, captured execution logs, wrote the submission report and demo script.
