# Add Day Offsets to Zod Date Schemas

## Repository and baseline

- Repository: https://github.com/colinhacks/zod
- Baseline tag: v4.6.7
- Baseline commit: b500a2ee95134f81d74da7911d7378dd2853d042
- Relevant source: `packages/zod/src/v4/classic/schemas.ts`

The repository is checked out at the pinned baseline inside the container at `/repo`. Dependencies are already installed. Implement the feature in the repository's own TypeScript source and public API.

## Objective

Add an `addDays(days)` method to Zod date schemas that returns a new date shifted by a whole number of days.

## Required behavior and API

`addDays(days: number)` is available on `z.date()` schemas and returns a schema that parses to a `Date`.

## Acceptance criteria

- Positive and negative integer day offsets shift the date correctly.
- The time of day is preserved.
- Month, year and leap-year boundaries are handled by the Date API.
- The input Date instance is not mutated.
- Existing date validation runs before the shift.
- Non-integer or non-finite offsets throw RangeError at schema construction.

## Edge cases

- Leap day transitions.
- Zero offset.
- Negative offsets across year boundaries.
- Dates with milliseconds.

## Constraints

- Preserve existing behavior and existing public APIs.
- Use the repository's existing architecture and TypeScript conventions.
- Do not edit tests or add dependencies.
- Do not use network access at runtime.
- The solution must build and the existing Vitest suite must continue to pass.

## Validation

The verifier runs a hidden feature suite for this API and an existing regression suite from the repository. Both must pass. Existing validation must run against the raw input before any transform introduced by this feature.
