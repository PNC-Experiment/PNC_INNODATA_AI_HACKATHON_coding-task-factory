# Implementation roadmap

| Phase | Scope | Gate | Status |
|---|---|---|---|
| 0 | Takeover, environment check, source investigation | Explain what is built and where | DONE |
| 1 | Architecture and design documents | Design documented | DONE |
| 2 | Core infrastructure (CLI, config, fs, inventory, fingerprint, schemas, reports) | `ctf inspect` works | DONE |
| 3 | AI provider abstraction + repository intelligence | Valid grounded candidates | DONE (provider implemented; live model not exercised) |
| 4 | Challenge generation and packaging | One complete bundle | DONE (4 bundles) |
| 5 | Reference solutions and independent tests | Patch + tester + traceability | DONE |
| 6 | Change-specific testers and validation | Baseline absent, reference pass, mutation detected, setup errors not absence, integrity held | DONE (4/4) |
| 7 | Meaningful variation | Distinctness measured, duplicates rejected | DONE (`DISTINCT`) |
| 8 | Repeatability | Repeated runs consistent | DONE (2 runs each) |
| 9 | Sandboxing and security | Implemented vs tested vs unverified separated | PARTIAL (no container runtime; honestly reported) |
| 10 | Full integration and FC1–FC9 | No hidden critical failure | DONE (8 VERIFIED, FC8 PARTIAL) |
| 11 | Demo and submission packaging | Demo reproducible, reports present | DONE |

## Remaining work (post-submission)

- Verify FC8 in an environment with Docker or bubblewrap.
- Exercise the LLM provider against a live model and record a fixture/live distinction.
- Expand the seed catalog to more repositories and more task types (bug-fix, refactor).
- Add semantic distinctness when a reliable embedding method is available.
