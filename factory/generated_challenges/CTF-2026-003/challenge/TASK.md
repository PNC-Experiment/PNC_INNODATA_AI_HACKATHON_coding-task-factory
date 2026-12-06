# Neutralise spreadsheet formula injection in exports

**Task ID:** CTF-2026-003
**Category:** security
**Difficulty:** medium
**Target repository:** smartnfc-attendance-suite
**Baseline revision:** 45eda35c5a68ee3d33917479d6da7f30c3b6c28f
**Repository snapshot fingerprint:** 530c517e9768a4449bf9d06bbe2d147e7b2f6789fa90f33ff0743982931f07e0

---

## 1. Context

You are working in an existing TypeScript (React) codebase (react, express, vite, socket.io, postgres.js). The change
is grounded in the following observed code:

- `server/services/admin.service.ts` — exportToCSV quotes cells but does not neutralise formula prefixes
- `server/services/admin.service.ts` — exportToExcel writes raw values into the worksheet
- `server/chief/admin.chief.ts` — handleExportReport feeds user-controlled student/faculty rows into both exporters

## 2. Problem

Exported cells include user-controlled values (names, roll numbers, e-mails). Spreadsheet applications execute text beginning with =, +, -, @ (or tab/CR) as formulas, so a crafted student name becomes a formula in the registrar's downloaded report.

## 3. Current behaviour

CSV values are quoted and quotes doubled, but formula prefixes survive. XLSX cells receive raw values.

## 4. Required behaviour

Both CSV and Excel exports neutralise formula-leading text (prefix an apostrophe) while leaving ordinary text unchanged and preserving genuine numbers as numbers.

## 5. Functional requirements

- FR1: String cells whose first non-whitespace character is =, +, -, @, tab or CR are prefixed with an apostrophe in CSV and XLSX.
- FR2: Ordinary text and finite numbers are unchanged (numbers stay numeric in XLSX).
- FR3: Existing CSV quoting (commas, quotes, newlines) remains correct.
- FR4: Control characters that can corrupt downstream parsers are removed.

## 6. Non-functional requirements

- NFR1: Sanitisation applies to every column, including accessor-derived values.
- NFR2: The export endpoint remains Admin-only.
- NFR3: PDF export is not regressed.

## 7. Constraints

- Do not change the export API request/response contract.
- Do not introduce new dependencies.

## 8. Out of scope

- PDF content sanitisation.
- Browser-side rendering of the export toolbar.
- Changing the export column set.

## 9. Scope of the change

Affected modules:

- `server/services/admin.service.ts`

Allowed paths:

- `server/services/`
- `server/chief/`

Protected paths (must not be modified):

- `tests/`
- `verification/`
- `tester/`

## 10. Acceptance criteria

- **AC1** CSV cells with dangerous prefixes are neutralised.
  - Expected: =, +, -, @ prefixed cells start with an apostrophe.
  - Verified by: POST /api/admin/export format=csv with seeded malicious values (checks A1, A2, A3)
- **AC2** Leading whitespace cannot hide a formula.
  - Expected: A value like ' =cmd' is still prefixed.
  - Verified by: CSV export (checks A4)
- **AC3** XLSX is sanitised without destroying numeric cells.
  - Expected: Malicious name prefixed; integer year remains a number.
  - Verified by: POST /api/admin/export format=excel parsed with SheetJS (checks A5)
- **AC4** Export behaviour is preserved.
  - Expected: CSV round-trips commas/quotes/newlines; ordinary values unchanged; PDF and format validation still work.
  - Verified by: CSV/XLSX/PDF export requests (checks R2, R3, R4, R5)
- **AC5** Authorization is preserved.
  - Expected: Student 403, anonymous 401.
  - Verified by: Export with student/no token (checks S1, S2)

## 11. Edge cases to consider

- Leading spaces before a formula character.
- Values containing commas, quotes and newlines.
- Negative numeric values versus strings beginning with '-'.
- Empty string / null cells.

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

- Only the admin export endpoint is exercised; other export surfaces are out of scope.
- Excel itself is not opened; the CSV/XLSX content is inspected programmatically.
- Challenge generation in this environment uses a curated, repository-grounded catalog; the LLM provider path is implemented but not exercised.
