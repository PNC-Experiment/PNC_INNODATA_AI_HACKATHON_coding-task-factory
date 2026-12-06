# Requirements — CTF-2026-001: Derive terminal liveness from heartbeat freshness

## Functional
- **FR-1**: FR1: Return effectiveStatus derived from last_heartbeat age: ONLINE within the freshness window, STALE after the window up to 60 minutes, OFFLINE beyond 60 minutes, UNKNOWN when no heartbeat exists.
- **FR-2**: FR2: Return heartbeatAgeSeconds as an integer (0 for future timestamps, null when no heartbeat).
- **FR-3**: FR3: Return isStale (true when the age exceeds the window or no heartbeat exists) and staleAfterMinutes.
- **FR-4**: FR4: Preserve reportedStatus with the stored status value and keep every pre-existing field.
- **FR-5**: FR5: Accept an optional staleAfterMinutes query parameter (integer 1..1440); reject anything else with HTTP 400.

## Non-functional
- **NFR-1**: NFR1: A stale heartbeat must never be reported as ONLINE.
- **NFR-2**: NFR2: The endpoint remains Admin-only and tenant-scoped.
- **NFR-3**: NFR3: No client-supplied value may disable staleness detection.

## Acceptance criteria
- **AC1** Every terminal row exposes derived liveness fields and a fresh heartbeat is ONLINE.
  - Expected: effectiveStatus, heartbeatAgeSeconds, isStale, reportedStatus and staleAfterMinutes are present; a 1-minute-old heartbeat is ONLINE and not stale.
  - Tester checks: A1, A2
- **AC2** Old heartbeats are classified by age, never as ONLINE.
  - Expected: A 2-hour-old heartbeat is OFFLINE and stale; a 30-minute-old heartbeat is STALE.
  - Tester checks: A3, A4
- **AC3** A terminal that never sent a heartbeat is UNKNOWN.
  - Expected: effectiveStatus UNKNOWN, heartbeatAgeSeconds null, isStale true.
  - Tester checks: A5
- **AC4** Clock skew cannot produce a negative age.
  - Expected: A future heartbeat yields heartbeatAgeSeconds 0 and ONLINE.
  - Tester checks: A6
- **AC5** The freshness window is bounded and validated.
  - Expected: staleAfterMinutes=1 reclassifies a 5-minute-old heartbeat; non-numeric or out-of-range values return HTTP 400.
  - Tester checks: A7, E1, E2
- **AC6** Authorization and tenant scoping are preserved.
  - Expected: 401 without a token, 403 for a student.
  - Tester checks: S1, S2
- **AC7** Existing behaviour is preserved.
  - Expected: Health, admin dashboard and student list endpoints still respond successfully.
  - Tester checks: R1, R2, R3

## Constraints
- Change only the admin terminal listing path; do not alter heartbeat ingest.
- Keep existing response field names for the current UI.

## Exclusions
- Push notifications or automatic incident creation for stale terminals.
- UI changes in the React terminal manager.
- Historical uptime calculation (a separate feature).

## Edge cases
- No heartbeat at all (null).
- Heartbeat exactly at the freshness boundary.
- Heartbeat timestamp in the future.
- staleAfterMinutes = 0, 1441, 'abc', or a negative number.
- Terminal stored status disagrees with heartbeat age.

## Traceability

| Criterion | Tester checks |
|---|---|
| AC1 | A1, A2 |
| AC2 | A3, A4 |
| AC3 | A5 |
| AC4 | A6 |
| AC5 | A7, E1, E2 |
| AC6 | S1, S2 |
| AC7 | R1, R2, R3 |
