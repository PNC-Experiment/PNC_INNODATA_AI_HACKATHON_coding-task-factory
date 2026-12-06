import { describe, expect, test } from "vitest";
import * as z from "zod/v4";

describe("array unique feature", () => {
  test("removes duplicates while preserving first-occurrence order", () => {
    expect(z.array(z.number()).unique().parse([3, 1, 3, 2, 1])).toEqual([3, 1, 2]);
  });

  test("supports a key selector", () => {
    const schema = z.array(z.object({ id: z.number(), name: z.string() })).unique({ key: (item) => item.id });
    expect(schema.parse([
      { id: 1, name: "first" },
      { id: 2, name: "second" },
      { id: 1, name: "duplicate" },
    ])).toEqual([
      { id: 1, name: "first" },
      { id: 2, name: "second" },
    ]);
  });

  test("handles empty arrays and leaves the input untouched", () => {
    expect(z.array(z.string()).unique().parse([])).toEqual([]);
    const input = ["a", "a", "b"];
    expect(z.array(z.string()).unique().parse(input)).toEqual(["a", "b"]);
    expect(input).toEqual(["a", "a", "b"]);
  });

  test("validates items before deduplicating", () => {
    expect(z.array(z.string()).unique().safeParse(["a", 1]).success).toBe(false);
    expect(() => z.array(z.string()).unique({ key: 1 as any })).toThrow(TypeError);
  });
});
