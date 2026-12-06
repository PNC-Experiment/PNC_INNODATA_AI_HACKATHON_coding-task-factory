# Add Stable Array Deduplication with Custom Key Selector

## Repository and baseline

- Repository: https://github.com/colinhacks/zod
- Baseline tag: v4.6.7
- Baseline commit: b500a2ee95134f81d74da7911d7378dd2853d042
- Relevant source: `packages/zod/src/v4/classic/schemas.ts`

The repository is checked out at the pinned baseline inside the container at `/repo`. Dependencies are already installed. Implement the feature in the repository's own TypeScript source and public API.

## Objective

Add a `unique(options?)` method to Zod array schemas that removes duplicate parsed items while preserving first-occurrence order.

## Required behavior and API

By default items are compared with `Set` SameValueZero semantics. An optional `key` function maps each parsed item to an identity value. The first item for each identity is retained. The input array is never mutated. Item validation runs before deduplication.

`unique(options?: { key?: (item) => unknown })` is available on `z.array(...)` schemas and returns a schema with the same element type.

## Acceptance criteria

- Duplicates are removed and first-occurrence order is preserved.
- A custom key selector controls identity.
- Empty arrays parse to empty arrays.
- Parsed input is not mutated.
- Invalid items still fail validation.
- A non-function key throws TypeError.

## Edge cases

- Duplicate object items with distinct identities.
- Empty arrays.
- Mixed primitive arrays.

## Constraints

- Preserve existing behavior and existing public APIs.
- Use the repository's existing architecture and TypeScript conventions.
- Do not edit tests or add dependencies.
- Do not use network access at runtime.
- The solution must build and the existing Vitest suite must continue to pass.
