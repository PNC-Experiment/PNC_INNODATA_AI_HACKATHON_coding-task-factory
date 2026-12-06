# Derive terminal liveness from heartbeat freshness

**Task ID:** CTF-2026-001
**Category:** observability
**Difficulty:** medium
**Target repository:** smartnfc-attendance-suite
**Baseline revision:** 45eda35c5a68ee3d33917479d6da7f30c3b6c28f
**Repository snapshot fingerprint:** 530c517e9768a4449bf9d06bbe2d147e7b2f6789fa90f33ff0743982931f07e0

---

## 1. Context

You are working in an existing TypeScript (React) codebase (react, express, vite, socket.io, postgres.js). The change
is grounded in the following observed code:

- `server/services/admin.service.ts` — getTerminals selects t.status and t.last_heartbeat but never compares heartbeat age to now
- `server/chief/admin.chief.ts` — handleGetTerminals forwards the service result without any liveness options
- `server/chief/device.chief.ts` — heartbeat ingest updates terminals.last_heartbeat/status

## 2. Problem

The terminal fleet screen trusts the stored status column. A terminal that stops sending heartbeats keeps its last status (often ONLINE) forever, so operators cannot distinguish a live reader from a dead one.

## 3. Current behaviour

GET /api/admin/terminals returns the stored status and last_heartbeat. No age, staleness or derived liveness is computed.

## 4. Required behaviour

Each terminal row must expose heartbeat-derived liveness (ONLINE/STALE/OFFLINE/UNKNOWN), the heartbeat age, a stale flag and the freshness window used, while preserving every existing field. The window must be adjustable per request within safe bounds.

## 5. Functional requirements

- FR1: Return effectiveStatus derived from last_heartbeat age: ONLINE within the freshness window, STALE after the window up to 60 minutes, OFFLINE beyond 60 minutes, UNKNOWN when no heartbeat exists.
- FR2: Return heartbeatAgeSeconds as an integer (0 for future timestamps, null when no heartbeat).
- FR3: Return isStale (true when the age exceeds the window or no heartbeat exists) and staleAfterMinutes.
- FR4: Preserve reportedStatus with the stored status value and keep every pre-existing field.
- FR5: Accept an optional staleAfterMinutes query parameter (integer 1..1440); reject anything else with HTTP 400.

## 6. Non-functional requirements

- NFR1: A stale heartbeat must never be reported as ONLINE.
- NFR2: The endpoint remains Admin-only and tenant-scoped.
- NFR3: No client-supplied value may disable staleness detection.

## 7. Constraints

- Change only the admin terminal listing path; do not alter heartbeat ingest.
- Keep existing response field names for the current UI.

## 8. Out of scope

- Push notifications or automatic incident creation for stale terminals.
- UI changes in the React terminal manager.
- Historical uptime calculation (a separate feature).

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

- **AC1** Every terminal row exposes derived liveness fields and a fresh heartbeat is ONLINE.
  - Expected: effectiveStatus, heartbeatAgeSeconds, isStale, reportedStatus and staleAfterMinutes are present; a 1-minute-old heartbeat is ONLINE and not stale.
  - Verified by: HTTP GET /api/admin/terminals with seeded terminals (checks A1, A2)
- **AC2** Old heartbeats are classified by age, never as ONLINE.
  - Expected: A 2-hour-old heartbeat is OFFLINE and stale; a 30-minute-old heartbeat is STALE.
  - Verified by: HTTP GET /api/admin/terminals (checks A3, A4)
- **AC3** A terminal that never sent a heartbeat is UNKNOWN.
  - Expected: effectiveStatus UNKNOWN, heartbeatAgeSeconds null, isStale true.
  - Verified by: HTTP GET /api/admin/terminals (checks A5)
- **AC4** Clock skew cannot produce a negative age.
  - Expected: A future heartbeat yields heartbeatAgeSeconds 0 and ONLINE.
  - Verified by: HTTP GET /api/admin/terminals (checks A6)
- **AC5** The freshness window is bounded and validated.
  - Expected: staleAfterMinutes=1 reclassifies a 5-minute-old heartbeat; non-numeric or out-of-range values return HTTP 400.
  - Verified by: HTTP GET /api/admin/terminals?staleAfterMinutes=... (checks A7, E1, E2)
- **AC6** Authorization and tenant scoping are preserved.
  - Expected: 401 without a token, 403 for a student.
  - Verified by: HTTP requests with no/other-role tokens (checks S1, S2)
- **AC7** Existing behaviour is preserved.
  - Expected: Health, admin dashboard and student list endpoints still respond successfully.
  - Verified by: HTTP smoke checks (checks R1, R2, R3)

## 11. Edge cases to consider

- No heartbeat at all (null).
- Heartbeat exactly at the freshness boundary.
- Heartbeat timestamp in the future.
- staleAfterMinutes = 0, 1441, 'abc', or a negative number.
- Terminal stored status disagrees with heartbeat age.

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

- Liveness is inferred from heartbeat age; it cannot prove the device is reachable right now.
- The freshness window is a policy constant, not a measured device property.
- The verifier does not exercise browser rendering of the terminal manager.
- Challenge generation in this environment uses a curated, repository-grounded catalog; the LLM provider path is implemented but not exercised.
