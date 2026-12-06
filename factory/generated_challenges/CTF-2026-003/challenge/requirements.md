# Requirements — CTF-2026-003: Neutralise spreadsheet formula injection in exports

## Functional
- **FR-1**: FR1: String cells whose first non-whitespace character is =, +, -, @, tab or CR are prefixed with an apostrophe in CSV and XLSX.
- **FR-2**: FR2: Ordinary text and finite numbers are unchanged (numbers stay numeric in XLSX).
- **FR-3**: FR3: Existing CSV quoting (commas, quotes, newlines) remains correct.
- **FR-4**: FR4: Control characters that can corrupt downstream parsers are removed.

## Non-functional
- **NFR-1**: NFR1: Sanitisation applies to every column, including accessor-derived values.
- **NFR-2**: NFR2: The export endpoint remains Admin-only.
- **NFR-3**: NFR3: PDF export is not regressed.

## Acceptance criteria
- **AC1** CSV cells with dangerous prefixes are neutralised.
  - Expected: =, +, -, @ prefixed cells start with an apostrophe.
  - Tester checks: A1, A2, A3
- **AC2** Leading whitespace cannot hide a formula.
  - Expected: A value like ' =cmd' is still prefixed.
  - Tester checks: A4
- **AC3** XLSX is sanitised without destroying numeric cells.
  - Expected: Malicious name prefixed; integer year remains a number.
  - Tester checks: A5
- **AC4** Export behaviour is preserved.
  - Expected: CSV round-trips commas/quotes/newlines; ordinary values unchanged; PDF and format validation still work.
  - Tester checks: R2, R3, R4, R5
- **AC5** Authorization is preserved.
  - Expected: Student 403, anonymous 401.
  - Tester checks: S1, S2

## Constraints
- Do not change the export API request/response contract.
- Do not introduce new dependencies.

## Exclusions
- PDF content sanitisation.
- Browser-side rendering of the export toolbar.
- Changing the export column set.

## Edge cases
- Leading spaces before a formula character.
- Values containing commas, quotes and newlines.
- Negative numeric values versus strings beginning with '-'.
- Empty string / null cells.

## Traceability

| Criterion | Tester checks |
|---|---|
| AC1 | A1, A2, A3 |
| AC2 | A4 |
| AC3 | A5 |
| AC4 | R2, R3, R4, R5 |
| AC5 | S1, S2 |
