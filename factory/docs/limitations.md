# Limitations

## Generation

- Offline generation uses a curated, repository-grounded catalog. The seeds are
  authored per challenge; the factory synthesises task documents, schemas,
  testers and validation from them. This is not unrestricted autonomous task
  invention.
- The LLM adapter is implemented but was not exercised against a live model in
  this environment (no credentials). Fixture responses are always labelled
  `simulated: true`.
- No semantic deduplication using embeddings was run; distinctness is lexical.

## Validation

- Regression protection is HTTP-level because the sample baseline has no test
  suite of its own.
- The tester checks behaviour over HTTP and SQL; it does not test browser
  rendering of the sample SPA.
- Mutation detection proves sensitivity to one deliberately removed behaviour,
  not exhaustive test strength.
- Repeatability was demonstrated over two runs per challenge; generation
  repeatability for stochastic LLM output is not claimed.

## Security

- No real sandbox was available (no Docker, no bubblewrap). Executed code ran
  local-restricted with timeouts and stripped credentials. This is not a
  security boundary.
- Resource limits (memory/CPU/PID) are not enforced locally.

## Scope

- The demonstration target is the SmartNFC sample application at baseline
  `45eda35c5a68ee3d33917479d6da7f30c3b6c28f`.
- Challenge areas were chosen from code evidence; they are not an exhaustive
  survey of the repository.

## Concurrency

- Two tester runs must not share one database at the same time: each run creates
  and drops its own tenant schema and the `public.organizations` fixture.
  Concurrent runs were observed to interfere once (baseline reported
  `INCONCLUSIVE`). Use one database per concurrent run, or serialize runs
  (`--test-concurrency=1` for the integration tests).
