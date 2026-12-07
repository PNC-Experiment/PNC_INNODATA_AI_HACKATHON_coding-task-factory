# Add Unicode-Aware Truncation to Zod String Schemas

## Repository and baseline

- Repository: https://github.com/colinhacks/zod
- Baseline tag: v4.6.7
- Baseline commit: b500a2ee95134f81d74da7911d7378dd2853d042
- Relevant source: `packages/zod/src/v4/classic/schemas.ts`

The repository is checked out at the pinned baseline inside the container at `/repo`. Dependencies are already installed. Implement the feature in the repository's own TypeScript source and public API.

## Objective

Add a `truncate(maxLength, suffix?)` method to Zod string schemas that shortens parsed strings without splitting Unicode code points and optionally appends a suffix.

## Required behavior and API

`truncate(maxLength: number, suffix?: string)` is available on `z.string()` schemas and returns a schema that parses to a string.

## Acceptance criteria

- Strings longer than maxLength are cut to at most maxLength code points.
- The suffix is included inside the maxLength budget.
- Strings at or below maxLength are returned unchanged.
- Unicode code points (including surrogate pairs) are never split.
- Existing string validation runs before truncation.
- Invalid maxLength or an oversized suffix throws at schema construction.

## Edge cases

- Empty strings and empty suffixes.
- A suffix equal to maxLength.
- Emoji and multi-byte characters.
- maxLength of zero.

## Constraints

- Preserve existing behavior and existing public APIs.
- Use the repository's existing architecture and TypeScript conventions.
- Do not edit tests or add dependencies.
- Do not use network access at runtime.
- The solution must build and the existing Vitest suite must continue to pass.

## Validation

The verifier runs a hidden feature suite for this API and an existing regression suite from the repository. Both must pass. Existing validation must run against the raw input before any transform introduced by this feature.
