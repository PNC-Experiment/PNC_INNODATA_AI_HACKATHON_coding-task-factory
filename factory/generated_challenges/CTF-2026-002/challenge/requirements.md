# Requirements — CTF-2026-002: Harden leave review decisions

## Functional
- **FR-1**: FR1: A REJECTED decision without a note of >= 5 trimmed characters returns HTTP 400 with code NOTE_REQUIRED_FOR_REJECTION and does not change the row.
- **FR-2**: FR2: A non-UUID leaveId returns HTTP 400 with code INVALID_LEAVE_ID instead of a database error.
- **FR-3**: FR3: A note longer than 500 characters returns HTTP 400 with code NOTE_TOO_LONG.
- **FR-4**: FR4: APPROVED decisions remain possible without a note, and valid rejections store the trimmed note.

## Non-functional
- **NFR-1**: NFR1: Failed validation must not partially update the leave row.
- **NFR-2**: NFR2: Error responses must not expose SQL details.
- **NFR-3**: NFR3: The endpoint remains Admin-only.

## Acceptance criteria
- **AC1** A rejection without a rationale is refused atomically.
  - Expected: HTTP 400 NOTE_REQUIRED_FOR_REJECTION and the leave remains PENDING.
  - Tester checks: A1
- **AC2** Malformed identifiers are client errors.
  - Expected: HTTP 400 for leaveId 'not-a-uuid'.
  - Tester checks: A2
- **AC3** Review notes are bounded.
  - Expected: 501 characters → HTTP 400 NOTE_TOO_LONG; exactly 500 → accepted.
  - Tester checks: A3, E1
- **AC4** Existing review behaviour is preserved.
  - Expected: Reasoned rejection and note-less approval still record decisions; a second review returns 404; the queue still lists.
  - Tester checks: R2, R3, R4, R5
- **AC5** Authorization is preserved.
  - Expected: Student reviewer gets 403; anonymous gets 401.
  - Tester checks: S1, S2

## Constraints
- Do not change the leave table schema.
- The existing first-reviewer-wins guard must be preserved.

## Exclusions
- Audit-ledger writes for leave decisions.
- Notifications to students when a decision is made.
- UI changes in the leave review screen.

## Edge cases
- Note consisting only of whitespace.
- Exactly 500 characters.
- Already-reviewed leave.
- Non-existent but well-formed UUID.

## Traceability

| Criterion | Tester checks |
|---|---|
| AC1 | A1 |
| AC2 | A2 |
| AC3 | A3, E1 |
| AC4 | R2, R3, R4, R5 |
| AC5 | S1, S2 |
