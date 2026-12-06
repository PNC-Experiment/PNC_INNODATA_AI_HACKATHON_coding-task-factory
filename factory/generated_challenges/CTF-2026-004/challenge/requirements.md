# Requirements — CTF-2026-004: Student roster search and bounded pagination

## Functional
- **FR-1**: FR1: search filters on name, roll_no or email using a case-insensitive literal match (LIKE wildcards in input are escaped).
- **FR-2**: FR2: limit must be an integer 1..100; page must be a positive integer and requires limit; invalid values return HTTP 400.
- **FR-3**: FR3: When search and/or limit are supplied, respond with data plus pagination {search, page, limit, total, totalPages}.
- **FR-4**: FR4: With no parameters, respond exactly as before ({ success, data: array }).

## Non-functional
- **NFR-1**: NFR1: All user input is bound as SQL parameters, never interpolated.
- **NFR-2**: NFR2: The endpoint remains Admin-only and tenant-scoped.
- **NFR-3**: NFR3: The count query must use the same filter as the data query.

## Acceptance criteria
- **AC1** Search matches name, roll number and e-mail.
  - Expected: A partial term returns only matching students, case-insensitively.
  - Tester checks: A1, A2, A3
- **AC2** Pagination is bounded and validated.
  - Expected: limit=2&page=2 returns two rows with correct metadata; page without limit, limit 0/101/non-numeric and page 0 return HTTP 400.
  - Tester checks: A4, A6, E1
- **AC3** LIKE wildcards are treated literally.
  - Expected: search=% matches only names containing a literal percent sign.
  - Tester checks: A5
- **AC4** Legacy behaviour and admin flows are preserved.
  - Expected: No parameters returns all rows without a pagination field; dashboard still works.
  - Tester checks: R1, R2
- **AC5** Authorization is preserved.
  - Expected: Student 403, anonymous 401.
  - Tester checks: S1, S2

## Constraints
- Do not change the students table schema.
- Preserve the legacy response shape when no parameters are used.

## Exclusions
- Sorting options.
- Changes to the students UI components.
- Search over other entities.

## Edge cases
- search='%' and search='_'.
- page beyond the last page (empty data, metadata still correct).
- limit=100 boundary.
- search with a quote character.

## Traceability

| Criterion | Tester checks |
|---|---|
| AC1 | A1, A2, A3 |
| AC2 | A4, A6, E1 |
| AC3 | A5 |
| AC4 | R1, R2 |
| AC5 | S1, S2 |
