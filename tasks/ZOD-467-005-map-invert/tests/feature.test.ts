import { describe, expect, test } from "vitest";
import * as z from "zod/v4";

describe("map invert feature", () => {
  test("swaps keys and values", () => {
    const schema = z.map(z.string(), z.number()).invert();
    const result = schema.parse(new Map([["a", 1], ["b", 2]]));
    expect(result).toBeInstanceOf(Map);
    expect(result.get(1)).toBe("a");
    expect(result.get(2)).toBe("b");
    expect(result.size).toBe(2);
  });

  test("keeps the last key for duplicate values", () => {
    const result = z.map(z.string(), z.number()).invert().parse(new Map([["a", 1], ["b", 1]]));
    expect(result.size).toBe(1);
    expect(result.get(1)).toBe("b");
  });

  test("supports empty maps and non-string values", () => {
    expect(z.map(z.string(), z.number()).invert().parse(new Map()).size).toBe(0);
    const result = z.map(z.number(), z.boolean()).invert().parse(new Map([[1, true], [2, false]]));
    expect(result.get(true)).toBe(1);
    expect(result.get(false)).toBe(2);
  });

  test("validates the source map before inverting", () => {
    expect(z.map(z.string(), z.number()).invert().safeParse(new Map([[1, 2]])).success).toBe(false);
    expect(z.map(z.string(), z.number()).invert().safeParse({}).success).toBe(false);
  });
});
