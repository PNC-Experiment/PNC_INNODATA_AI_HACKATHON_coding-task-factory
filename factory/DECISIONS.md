# Decisions

The detailed rationale table lives in [`docs/design-decisions.md`](docs/design-decisions.md).
Summary of the decisions that shape the project:

| ID | Decision | Status |
|---|---|---|
| D1 | Zero-dependency TypeScript run by Node 22 type stripping | Accepted |
| D2 | CLI-first; no web dashboard | Accepted |
| D3 | Repository-grounded challenge catalog for offline generation; LLM adapter optional | Accepted |
| D4 | The change-specific tester is the acceptance suite | Accepted |
| D5 | Each bundle embeds a copy of the tester engine so it is standalone | Accepted |
| D6 | Baseline snapshots via `git archive` (copy fallback) | Accepted |
| D7 | Tester provisions its own tenant fixture in a disposable DB | Accepted |
| D8 | Database name guard `ctf_verify*` | Accepted |
| D9 | Mutation check is mandatory in validation | Accepted |
| D10 | Lexical, explainable distinctness metrics | Accepted |
| D11 | Local execution is labelled unsafe and requires `--unsafe-local` | Accepted |
| D12 | FC8 reported PARTIAL because isolation could not be tested | Accepted (honest status) |
