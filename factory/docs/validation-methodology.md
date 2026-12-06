# Validation methodology

## Three test layers

| Layer | What it proves | Where |
|---|---|---|
| A. Factory self-tests | The factory's own code works | `tests/` |
| B. Change-specific tester | One exact challenge is absent in the baseline and present/correct in the updated repo | `generated_challenges/*/tester/` |
| C. Challenge validation | The challenge bundle as a whole is well-formed, solvable and resistant to a broken solution | `generated_challenges/*/validation/` |

Passing one layer does not imply another.

## What counts as proof

- **Baseline absence:** every acceptance check must fail *behaviourally* on the
  baseline. A server-start, import, database or authentication failure is a
  setup error (`INCONCLUSIVE`), never absence.
- **Reference presence:** all mandatory acceptance, edge, security and regression
  checks must pass.
- **Regression:** the tester's regression checks must pass on the reference.
- **Test integrity:** hashes of the tester and tests recorded at generation must
  match at validation time, and the patch must not touch protected paths.
- **Meaningful change:** baseline acceptance 0/N and reference acceptance N/N,
  with at least one source file changed (not docs/tests only).
- **Mutation sensitivity:** a deliberately corrupted reference must be rejected
  by the same tester.

## Negative control

Running `--expect present` against the baseline must fail with
`FEATURE_NOT_PRESENT`. This is recorded during validation of the C-05 sample in
the workspace audit and is supported by the engine's present-mode logic.

## What is not proven

- No human reviewed the generated challenge statements in this run.
- Regression protection is limited to HTTP-level checks because the sample
  baseline ships no test suite.
- The tester cannot prove the absence of unknown bugs; it proves the stated
  criteria.
- Repeatability covers validation outcomes, not byte-identical LLM generation.
