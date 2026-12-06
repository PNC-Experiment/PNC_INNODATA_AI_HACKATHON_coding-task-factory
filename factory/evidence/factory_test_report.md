# Factory test report

| Test category | Total | Passed | Failed | Skipped | Status |
|---|---:|---:|---:|---:|---|
| Unit tests | 25 | 25 | 0 | 0 | PASS |
| Security tests | 4 | 4 | 0 | 0 | PASS |
| Integration tests (CLI) | 3 | 3 | 0 | 0 | PASS |
| Integration tests (gated: validation + repeatability) | 2 | 2 | 0 | 0 | PASS (requires CTF_TARGET_REPO and CTF_DB_URL) |

Distinct test cases: 34; passed when executed: 34; failed: 0.

## Notes

- The default selftest run executes 32 tests and skips the 2 environment-gated integration tests.
- Both gated tests were executed with a disposable PostgreSQL database and the baseline repository and passed.
- Test files must run with --test-concurrency=1 when they share one disposable database; concurrent runs interfered in one observed run.

Logs: `evidence/execution_logs/selftest-default.log`, `evidence/execution_logs/integration-gated.log`.
