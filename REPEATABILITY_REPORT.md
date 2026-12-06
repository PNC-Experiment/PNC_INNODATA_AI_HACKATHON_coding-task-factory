# Repeatability Report

## What was repeated

- Reference patches were generated twice from a clean baseline; regenerated patches are deterministic text artifacts.
- Feature tests were executed at least three times per task: combined baseline (all failed), per-task NOP (all failed), per-task Oracle (all passed), plus mutation runs.
- Regression files were executed in NOP and Oracle phases for every task.
- Pass/fail structure was identical across repetitions: `evidence/local/summary.json`, `evidence/mutation/*`.
- Baseline identity was unchanged: tag `v4.6.7`, commit `b500a2ee95134f81d74da7911d7378dd2853d042`.

## What was not demonstrated

- Three independent full task-generation runs from an LLM provider: the Factory was not used with an LLM provider for these five tasks. Generation was deterministic template/patch based, so no stochastic model variation is claimed.
- Repeated Harbor trials: blocked by Docker.
- Bit-for-bit reproducibility of `pnpm install`: the upstream `nub@0.8.3` package manager is unavailable in the registry; pnpm 10.12.1 resolved dependencies from the locked versions. The Dockerfile records this workaround.

## Conclusion

Local behavioral repeatability is demonstrated. Full pipeline and Harbor repeatability remain PARTIAL.
