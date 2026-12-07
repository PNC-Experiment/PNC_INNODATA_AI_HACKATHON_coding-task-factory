import { describe, expect, test } from "vitest";
import * as z from "zod/v4";

describe("array unique feature", () => {
  test("removes duplicates while preserving first-seen order", () => {
    const schema = z.array(z.number()).unique();
    expect(schema.parse([2, 1, 2, 3, 1, 4])).toEqual([2, 1, 3, 4]);
    expect(schema.parse([])).toEqual([]);
  });

  test("supports a custom identity key", () => {
    const schema = z
      .array(z.object({ id: z.number(), name: z.string() }))
      .unique({ key: (item) => item.id });
    expect(schema.parse([{ id: 1, name: "a" }, { id: 1, name: "b" }, { id: 2, name: "c" }])).toEqual([
      { id: 1, name: "a" },
      { id: 2, name: "c" },
    ]);
  });

  test("handles NaN identities consistently", () => {
    const schema = z.array(z.union([z.number(), z.nan()])).unique();
    expect(schema.parse([Number.NaN, Number.NaN, 1])).toEqual([Number.NaN, 1]);
  });

  test("validates elements before deduplicating", () => {
    const schema = z.array(z.number()).unique();
    expect(schema.safeParse([1, "2"]).success).toBe(false);
  });

  test("rejects a non-function key eagerly", () => {
    expect(z.array(z.number()).unique().parse([1, 1])).toEqual([1]);
    expect(() => z.array(z.number()).unique({ key: "id" as any })).toThrow(TypeError);
  });
});
