# Add Stable Deduplication to Zod Array Schemas

## Repository and baseline

- Repository: https://github.com/colinhacks/zod
- Baseline tag: v4.6.7
- Baseline commit: b500a2ee95134f81d74da7911d7378dd2853d042
- Relevant source: `packages/zod/src/v4/classic/schemas.ts`

The repository is checked out at the pinned baseline inside the container at `/repo`. Dependencies are already installed. Implement the feature in the repository's own TypeScript source and public API.

## Objective

Add a `unique(options?)` method to Zod array schemas that removes duplicate parsed elements while preserving first-seen order, with optional custom identity extraction.

## Required behavior and API

`unique(options?: { key?: (item) => unknown })` is available on `z.array(...)` schemas and returns a schema that parses to an array.

## Acceptance criteria

- Duplicate elements are removed.
- First-seen order is preserved.
- An optional key function controls identity.
- NaN values are deduplicated consistently.
- Existing array element validation runs before deduplication.
- A non-function key throws TypeError at schema construction.

## Edge cases

- Empty arrays.
- All elements equal.
- Objects with equal content but distinct references.
- NaN and mixed primitive types.

## Constraints

- Preserve existing behavior and existing public APIs.
- Use the repository's existing architecture and TypeScript conventions.
- Do not edit tests or add dependencies.
- Do not use network access at runtime.
- The solution must build and the existing Vitest suite must continue to pass.

## Validation

The verifier runs a hidden feature suite for this API and an existing regression suite from the repository. Both must pass. Existing validation must run against the raw input before any transform introduced by this feature.
