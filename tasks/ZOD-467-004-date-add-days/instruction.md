# Add Immutable Day Arithmetic to Zod Date Schemas

## Repository and baseline

- Repository: https://github.com/colinhacks/zod
- Baseline tag: v4.6.7
- Baseline commit: b500a2ee95134f81d74da7911d7378dd2853d042
- Relevant source: `packages/zod/src/v4/classic/schemas.ts`

The repository is checked out at the pinned baseline inside the container at `/repo`. Dependencies are already installed. Implement the feature in the repository's own TypeScript source and public API.

## Objective

Add an `addDays(days)` method to Zod date schemas that shifts parsed dates by an exact number of 24-hour periods.

## Required behavior and API

The method returns a schema that produces a new `Date` shifted by `days * 86_400_000` milliseconds. The original input Date object is never mutated. `days` must be a finite integer; otherwise schema construction throws RangeError. Existing date validation still applies to the input.

`addDays(days: number)` is available on `z.date()` schemas and returns a schema that parses to a Date.

## Acceptance criteria

- Positive and negative integer shifts produce the correct instant.
- Month, year and leap-day rollovers work.
- Input Date objects are not mutated.
- Fractional, NaN and infinite day counts throw RangeError.
- Non-Date inputs still fail validation.

## Edge cases

- Leap day 2024-02-29.
- Year rollover.
- Zero days.

## Constraints

- Preserve existing behavior and existing public APIs.
- Use the repository's existing architecture and TypeScript conventions.
- Do not edit tests or add dependencies.
- Do not use network access at runtime.
- The solution must build and the existing Vitest suite must continue to pass.
