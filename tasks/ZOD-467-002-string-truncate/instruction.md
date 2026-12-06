# Add Unicode-Aware String Truncation with Suffix Support

## Repository and baseline

- Repository: https://github.com/colinhacks/zod
- Baseline tag: v4.6.7
- Baseline commit: b500a2ee95134f81d74da7911d7378dd2853d042
- Relevant source: `packages/zod/src/v4/classic/schemas.ts`

The repository is checked out at the pinned baseline inside the container at `/repo`. Dependencies are already installed. Implement the feature in the repository's own TypeScript source and public API.

## Objective

Add a `truncate(maxLength, suffix?)` method to Zod string schemas that shortens parsed strings without splitting Unicode code points.

## Required behavior and API

The result contains at most `maxLength` Unicode code points. When truncation is needed, the suffix is appended and its code points count toward the limit. Strings already within the limit are returned unchanged. `maxLength` must be a non-negative integer, the suffix must be a string, and the suffix must fit inside `maxLength`.

`truncate(maxLength: number, suffix?: string)` is available on `z.string()` schemas and returns a schema that parses to a string.

## Acceptance criteria

- Long strings are shortened to at most maxLength code points.
- The suffix is included within the limit.
- Short strings are unchanged.
- Emoji and other surrogate-pair characters are never split.
- Negative or fractional limits throw RangeError.
- A suffix longer than the limit throws RangeError.

## Edge cases

- Empty suffix.
- Suffix exactly equal to the limit.
- Input with astral Unicode characters.

## Constraints

- Preserve existing behavior and existing public APIs.
- Use the repository's existing architecture and TypeScript conventions.
- Do not edit tests or add dependencies.
- Do not use network access at runtime.
- The solution must build and the existing Vitest suite must continue to pass.
