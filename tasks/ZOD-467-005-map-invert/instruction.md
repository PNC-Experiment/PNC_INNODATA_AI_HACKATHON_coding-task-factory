# Add Key/Value Inversion to Zod Map Schemas

## Repository and baseline

- Repository: https://github.com/colinhacks/zod
- Baseline tag: v4.6.7
- Baseline commit: b500a2ee95134f81d74da7911d7378dd2853d042
- Relevant source: `packages/zod/src/v4/classic/schemas.ts`

The repository is checked out at the pinned baseline inside the container at `/repo`. Dependencies are already installed. Implement the feature in the repository's own TypeScript source and public API.

## Objective

Add an `invert()` method to Zod map schemas that swaps keys and values after validation, keeping the last key for duplicate values.

## Required behavior and API

`invert()` is available on `z.map(keySchema, valueSchema)` schemas and returns a schema that parses to `Map<value, key>`.

## Acceptance criteria

- Every key/value pair is swapped.
- The output is a Map instance.
- For duplicate values, the last source key wins.
- Empty maps produce empty maps.
- Existing key and value validation runs before inversion.
- Invalid input fails validation instead of throwing during inversion.

## Edge cases

- Boolean and numeric keys after inversion.
- Duplicate values.
- Empty maps.
- Non-Map input.

## Constraints

- Preserve existing behavior and existing public APIs.
- Use the repository's existing architecture and TypeScript conventions.
- Do not edit tests or add dependencies.
- Do not use network access at runtime.
- The solution must build and the existing Vitest suite must continue to pass.

## Validation

The verifier runs a hidden feature suite for this API and an existing regression suite from the repository. Both must pass. Existing validation must run against the raw input before any transform introduced by this feature.
