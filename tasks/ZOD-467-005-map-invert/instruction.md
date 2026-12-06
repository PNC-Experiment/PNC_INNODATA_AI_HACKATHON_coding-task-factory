# Add Map Key-Value Inversion to Zod Map Schemas

## Repository and baseline

- Repository: https://github.com/colinhacks/zod
- Baseline tag: v4.6.7
- Baseline commit: b500a2ee95134f81d74da7911d7378dd2853d042
- Relevant source: `packages/zod/src/v4/classic/schemas.ts`

The repository is checked out at the pinned baseline inside the container at `/repo`. Dependencies are already installed. Implement the feature in the repository's own TypeScript source and public API.

## Objective

Add an `invert()` method to Zod map schemas that swaps parsed map keys and values.

## Required behavior and API

The returned schema parses a Map into a new Map whose keys are the original values and whose values are the original keys. If several entries share a value, the last entry wins, matching normal Map insertion semantics. Source keys and values are validated before inversion.

`invert()` is available on `z.map(keySchema, valueSchema)` schemas and returns a schema that parses to a Map with swapped key and value types.

## Acceptance criteria

- Keys and values are swapped.
- Duplicate values keep the last key.
- Empty maps invert to empty maps.
- Non-string key and value types are supported.
- Invalid source maps still fail validation.

## Edge cases

- Duplicate values.
- Boolean and numeric keys.
- Empty map.

## Constraints

- Preserve existing behavior and existing public APIs.
- Use the repository's existing architecture and TypeScript conventions.
- Do not edit tests or add dependencies.
- Do not use network access at runtime.
- The solution must build and the existing Vitest suite must continue to pass.
