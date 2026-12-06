# Student roster search and bounded pagination

**Task ID:** CTF-2026-004
**Category:** api-feature
**Difficulty:** medium
**Target repository:** smartnfc-attendance-suite
**Baseline revision:** 45eda35c5a68ee3d33917479d6da7f30c3b6c28f
**Repository snapshot fingerprint:** 530c517e9768a4449bf9d06bbe2d147e7b2f6789fa90f33ff0743982931f07e0

---

## 1. Context

You are working in an existing TypeScript (React) codebase (react, express, vite, socket.io, postgres.js). The change
is grounded in the following observed code:

- `server/services/admin.service.ts` — getAllStudents selects every student with no filter or limit
- `server/chief/admin.chief.ts` — handleGetAllStudents ignores query parameters

## 2. Problem

The roster endpoint always returns the whole student table. Institutions with thousands of students cannot search by name/roll/e-mail and the UI must paginate client-side, so every request transfers everything.

## 3. Current behaviour

GET /api/admin/students returns { success, data: [all students] }. Query parameters are ignored.

## 4. Required behaviour

Optional search (case-insensitive, literal, over name/roll/email), optional limit (1..100) and page (>= 1, requires limit), with pagination metadata. When no parameter is supplied the legacy array response is unchanged.

## 5. Functional requirements

- FR1: search filters on name, roll_no or email using a case-insensitive literal match (LIKE wildcards in input are escaped).
- FR2: limit must be an integer 1..100; page must be a positive integer and requires limit; invalid values return HTTP 400.
- FR3: When search and/or limit are supplied, respond with data plus pagination {search, page, limit, total, totalPages}.
- FR4: With no parameters, respond exactly as before ({ success, data: array }).

## 6. Non-functional requirements

- NFR1: All user input is bound as SQL parameters, never interpolated.
- NFR2: The endpoint remains Admin-only and tenant-scoped.
- NFR3: The count query must use the same filter as the data query.

## 7. Constraints

- Do not change the students table schema.
- Preserve the legacy response shape when no parameters are used.

## 8. Out of scope

- Sorting options.
- Changes to the students UI components.
- Search over other entities.

## 9. Scope of the change

Affected modules:

- `server/services/admin.service.ts`
- `server/chief/admin.chief.ts`

Allowed paths:

- `server/services/`
- `server/chief/`

Protected paths (must not be modified):

- `tests/`
- `verification/`
- `tester/`

## 10. Acceptance criteria

- **AC1** Search matches name, roll number and e-mail.
  - Expected: A partial term returns only matching students, case-insensitively.
  - Verified by: GET /api/admin/students?search=... (checks A1, A2, A3)
- **AC2** Pagination is bounded and validated.
  - Expected: limit=2&page=2 returns two rows with correct metadata; page without limit, limit 0/101/non-numeric and page 0 return HTTP 400.
  - Verified by: GET /api/admin/students?limit=&page= (checks A4, A6, E1)
- **AC3** LIKE wildcards are treated literally.
  - Expected: search=% matches only names containing a literal percent sign.
  - Verified by: GET /api/admin/students?search=%25 (checks A5)
- **AC4** Legacy behaviour and admin flows are preserved.
  - Expected: No parameters returns all rows without a pagination field; dashboard still works.
  - Verified by: GET /api/admin/students and /api/admin/dashboard-stats (checks R1, R2)
- **AC5** Authorization is preserved.
  - Expected: Student 403, anonymous 401.
  - Verified by: Roster request with student/no token (checks S1, S2)

## 11. Edge cases to consider

- search='%' and search='_'.
- page beyond the last page (empty data, metadata still correct).
- limit=100 boundary.
- search with a quote character.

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

- Filtering is exercised over the admin roster endpoint only.
- Sort order is the repository default (name ASC); the checks do not impose a new order.
- Challenge generation in this environment uses a curated, repository-grounded catalog; the LLM provider path is implemented but not exercised.
