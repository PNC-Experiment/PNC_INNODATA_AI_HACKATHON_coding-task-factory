# Harden leave review decisions

**Task ID:** CTF-2026-002
**Category:** api-validation
**Difficulty:** easy
**Target repository:** smartnfc-attendance-suite
**Baseline revision:** 45eda35c5a68ee3d33917479d6da7f30c3b6c28f
**Repository snapshot fingerprint:** 530c517e9768a4449bf9d06bbe2d147e7b2f6789fa90f33ff0743982931f07e0

---

## 1. Context

You are working in an existing TypeScript (React) codebase (react, express, vite, socket.io, postgres.js). The change
is grounded in the following observed code:

- `server/chief/leave.chief.ts` — handleReviewLeave validates status only; leaveId is passed unchecked to SQL
- `server/services/leave.service.ts` — reviewLeave runs an UPDATE ... WHERE leave_id = $5 with the raw string

## 2. Problem

A rejected leave can be recorded with no rationale, a malformed leave id produces an opaque 500 from a UUID cast, and arbitrarily long notes are stored. A rejection is a decision a student can contest, so it needs a reason and clean input handling.

## 3. Current behaviour

PUT /api/admin/leaves/:leaveId/review accepts a rejection without a note, accepts notes of any length, and returns 500 for a non-UUID id.

## 4. Required behaviour

Rejections require a trimmed note of at least 5 characters; notes are limited to 500 characters; malformed leave ids return 400 with a machine-readable code; valid decisions keep working exactly as before.

## 5. Functional requirements

- FR1: A REJECTED decision without a note of >= 5 trimmed characters returns HTTP 400 with code NOTE_REQUIRED_FOR_REJECTION and does not change the row.
- FR2: A non-UUID leaveId returns HTTP 400 with code INVALID_LEAVE_ID instead of a database error.
- FR3: A note longer than 500 characters returns HTTP 400 with code NOTE_TOO_LONG.
- FR4: APPROVED decisions remain possible without a note, and valid rejections store the trimmed note.

## 6. Non-functional requirements

- NFR1: Failed validation must not partially update the leave row.
- NFR2: Error responses must not expose SQL details.
- NFR3: The endpoint remains Admin-only.

## 7. Constraints

- Do not change the leave table schema.
- The existing first-reviewer-wins guard must be preserved.

## 8. Out of scope

- Audit-ledger writes for leave decisions.
- Notifications to students when a decision is made.
- UI changes in the leave review screen.

## 9. Scope of the change

Affected modules:

- `server/chief/leave.chief.ts`

Allowed paths:

- `server/chief/`
- `server/services/`

Protected paths (must not be modified):

- `tests/`
- `verification/`
- `tester/`

## 10. Acceptance criteria

- **AC1** A rejection without a rationale is refused atomically.
  - Expected: HTTP 400 NOTE_REQUIRED_FOR_REJECTION and the leave remains PENDING.
  - Verified by: HTTP PUT review of a seeded pending leave (checks A1)
- **AC2** Malformed identifiers are client errors.
  - Expected: HTTP 400 for leaveId 'not-a-uuid'.
  - Verified by: HTTP PUT /api/admin/leaves/not-a-uuid/review (checks A2)
- **AC3** Review notes are bounded.
  - Expected: 501 characters → HTTP 400 NOTE_TOO_LONG; exactly 500 → accepted.
  - Verified by: HTTP PUT review with long notes (checks A3, E1)
- **AC4** Existing review behaviour is preserved.
  - Expected: Reasoned rejection and note-less approval still record decisions; a second review returns 404; the queue still lists.
  - Verified by: HTTP review and list requests (checks R2, R3, R4, R5)
- **AC5** Authorization is preserved.
  - Expected: Student reviewer gets 403; anonymous gets 401.
  - Verified by: HTTP review with student/no token (checks S1, S2)

## 11. Edge cases to consider

- Note consisting only of whitespace.
- Exactly 500 characters.
- Already-reviewed leave.
- Non-existent but well-formed UUID.

## 12. Environment and setup

- Language/runtime: TypeScript (React) on {{RUNTIME}}.
- Dependencies: {{DEPENDENCY_INSTALL}}.
- Database: {{DATABASE}} (connection is supplied through `DATABASE_URL`).
- Setup: Install dependencies with `npm ci` in the target repository, provide `DATABASE_URL` and `JWT_SECRET`, then start the server with `npm run dev:server` (Express on PORT, default 3001).

## 13. How your work is evaluated

Run the standalone tester: `node tester/verify.mjs --target <repo> --expect present --db-url <disposable-db>` (or `node tests/run-tests.mjs --target <repo> --db-url <db>`). Baseline absence uses `--expect absent` against the recorded baseline revision.

You will be evaluated by a change-specific tester that is independent of the
reference implementation. It checks the acceptance criteria above against both
the unmodified baseline (where the behaviour must be absent) and your updated
repository. Existing regression tests must keep passing. Do not modify the
tester, the tests or the test manifest; doing so fails test-integrity checks.

## 14. Assumptions and limitations

- Checks exercise the HTTP review workflow; browser rendering is not covered.
- The note-length limit is a policy choice (500), not a database constraint.
- Challenge generation in this environment uses a curated, repository-grounded catalog; the LLM provider path is implemented but not exercised.
