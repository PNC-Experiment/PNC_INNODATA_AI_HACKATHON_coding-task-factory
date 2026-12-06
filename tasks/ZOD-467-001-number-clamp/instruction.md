# Add Range Clamping to Zod Number Schemas

## Repository and baseline

- Repository: https://github.com/colinhacks/zod
- Baseline tag: v4.6.7
- Baseline commit: b500a2ee95134f81d74da7911d7378dd2853d042
- Relevant source: `packages/zod/src/v4/classic/schemas.ts`

The repository is checked out at the pinned baseline inside the container at `/repo`. Dependencies are already installed. Implement the feature in the repository's own TypeScript source and public API.

## Objective

Add a `clamp(min, max)` method to Zod number schemas that constrains parsed numeric output to an inclusive range.

## Required behavior and API

Calling `z.number().clamp(min, max)` returns a schema whose parsed output is `Math.min(max, Math.max(min, value))`. Existing checks such as `.int()`, `.min()` and `.max()` still run against the input before clamping. Bounds must be numbers and `min <= max`; invalid bounds fail eagerly when the schema is built.

`clamp(minValue: number, maxValue: number)` is available on `z.number()` schemas and returns a schema that parses to a number.

## Acceptance criteria

- Parsed values below min become min.
- Parsed values above max become max.
- In-range values are unchanged.
- Existing number validation runs before clamping.
- min > max throws RangeError at schema construction.
- NaN bounds throw TypeError.

## Edge cases

- Negative and zero bounds.
- Inclusive endpoints.
- Repeated parses do not mutate state.

## Constraints

- Preserve existing behavior and existing public APIs.
- Use the repository's existing architecture and TypeScript conventions.
- Do not edit tests or add dependencies.
- Do not use network access at runtime.
- The solution must build and the existing Vitest suite must continue to pass.
