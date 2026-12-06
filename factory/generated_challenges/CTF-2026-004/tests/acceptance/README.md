# Acceptance suite

The acceptance suite for CTF-2026-004 is the change-specific tester in `../tester/`.
Its checks are mapped to acceptance criteria in `../test-manifest.json`.

Run everything with:

```bash
node tests/run-tests.mjs --target <repo> --db-url <disposable-db>
```

The tester report categorises each check as acceptance, edge, security or regression.
