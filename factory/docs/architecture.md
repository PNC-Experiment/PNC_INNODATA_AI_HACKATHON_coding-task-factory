# Architecture

## Overview

The factory is a CLI-first, dependency-free TypeScript program (executed by Node
22 native type stripping) organised by responsibility:

```mermaid
flowchart TB
  subgraph CLI
    M["src/cli/main.ts<br/>command parsing, exit codes"]
  end
  subgraph Repository
    D["repository/discover.ts<br/>path + git state"]
    I["repository/inventory.ts<br/>files, languages, frameworks, commands, fingerprint"]
    S["repository/secrets.ts<br/>name-only sensitive file detection"]
  end
  subgraph Intelligence
    X["intelligence/extract.ts<br/>modules, routes, tables, symbols, risk flags"]
  end
  subgraph Generation
    C["task-generation/catalog.ts<br/>seed loading + grounding"]
    G["task-generation/generate.ts<br/>challenge + bundle rendering"]
    SCH["task-generation/schema.ts<br/>runtime schema validation"]
    T["change-specific-tester/render.ts<br/>per-challenge tester"]
  end
  subgraph Validation
    P["challenge-validation/pipeline.ts<br/>10-step validation"]
    B["challenge-validation/bundle.ts<br/>bundle manifest"]
  end
  subgraph Quality
    DS["distinctness/compare.ts"]
    RP["repeatability/repeat.ts"]
    GATE["reporting/gates.ts<br/>FC1–FC9"]
  end
  subgraph Execution
    SB["sandbox/index.ts<br/>docker | local-restricted"]
  end
  subgraph Providers
    PR["providers/<br/>OpenAI-compatible + fixture"]
  end

  M --> D --> I
  I --> S
  I --> X
  M --> G
  X --> G
  C --> G
  SCH --> G
  G --> T
  M --> P
  P --> SB
  P --> B
  M --> DS
  M --> RP
  RP --> P
  M --> GATE
  M --> PR
```

## Module responsibilities

| Module | Responsibility |
|---|---|
| `src/cli/main.ts` | Command dispatch, argument parsing, output, exit codes |
| `src/core/errors.ts` | Typed errors and the exit-code contract |
| `src/core/challenge-types.ts` | The challenge data contract |
| `src/repository/discover.ts` | Repository root resolution and git state |
| `src/repository/inventory.ts` | File walk with exclusions, language/framework detection, commands, content-addressed fingerprint |
| `src/repository/secrets.ts` | Detects sensitive files by name; never reads values |
| `src/intelligence/extract.ts` | Regex-based structural facts with file/line provenance |
| `src/task-generation/catalog.ts` | Loads seeds, checks grounding against the target |
| `src/task-generation/generate.ts` | Builds challenge objects and writes bundles |
| `src/task-generation/schema.ts` | Dependency-free runtime schema validation |
| `src/change-specific-tester/render.ts` | Materialises the tester, README and manifest per challenge |
| `src/challenge-validation/pipeline.ts` | Baseline/reference/mutation execution, integrity and meaningful-change checks |
| `src/challenge-validation/bundle.ts` | Bundle manifest collection and refresh |
| `src/distinctness/compare.ts` | Pairwise Jaccard metrics and duplicate detection |
| `src/repeatability/repeat.ts` | Repeated runs and consistency comparison |
| `src/sandbox/index.ts` | Execution backends and credential stripping |
| `src/providers/*` | Provider abstraction, OpenAI-compatible adapter, fixture provider |
| `src/reporting/gates.ts` | FC1–FC9 evidence-based status report |

## Key boundaries

1. **Factory vs target.** The factory never modifies the target repository. It
   reads it and creates disposable copies from a recorded revision with
   `git archive`. All target writes happen in temp directories that are removed
   afterwards.
2. **Factory self-tests vs challenge tests vs change-specific testers.** Three
   layers, kept separate: `tests/` (factory), `generated_challenges/*/tests/`
   (challenge suite wrappers), `generated_challenges/*/tester/` (independent
   change-specific verifier).
3. **Deterministic orchestration vs AI.** Everything except optional AI review is
   deterministic. AI review is a pluggable provider and is recorded in the
   challenge provenance, including whether it was simulated.

## Runtime model

- Node 22 executes `.ts` files directly (type stripping); no bundler or `tsc` is
  required to run the factory.
- The generated testers are plain ESM JavaScript so they run without `tsx`.
  They start the target with the target's own `tsx`.
- Zero third-party dependencies in `package.json`.
