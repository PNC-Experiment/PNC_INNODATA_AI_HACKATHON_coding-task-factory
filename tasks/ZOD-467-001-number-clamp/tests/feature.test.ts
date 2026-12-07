import { describe, expect, test } from "vitest";
import * as z from "zod/v4";

describe("number clamp feature", () => {
  test("clamps values into the inclusive range", () => {
    const schema = z.number().clamp(1, 10);
    expect(schema.parse(-5)).toBe(1);
    expect(schema.parse(1)).toBe(1);
    expect(schema.parse(5)).toBe(5);
    expect(schema.parse(10)).toBe(10);
    expect(schema.parse(99)).toBe(10);
  });

  test("runs existing validation before clamping", () => {
    const schema = z.number().int().clamp(0, 3);
    expect(schema.parse(9)).toBe(3);
    expect(schema.safeParse(1.5).success).toBe(false);
    expect(schema.safeParse("7").success).toBe(false);
  });

  test("rejects invalid bounds eagerly", () => {
    expect(z.number().clamp(1, 2).parse(5)).toBe(2);
    expect(() => z.number().clamp(5, 1)).toThrow(RangeError);
    expect(() => z.number().clamp(Number.NaN, 1)).toThrow(TypeError);
  });

  test("is immutable across repeated parses", () => {
    const schema = z.number().clamp(-2, 2);
    expect(schema.parse(100)).toBe(2);
    expect(schema.parse(-100)).toBe(-2);
    expect(schema.parse(0)).toBe(0);
  });
});
