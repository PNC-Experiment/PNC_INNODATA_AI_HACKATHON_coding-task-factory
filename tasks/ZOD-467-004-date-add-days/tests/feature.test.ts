import { describe, expect, test } from "vitest";
import * as z from "zod/v4";

describe("date addDays feature", () => {
  test("shifts dates forward and backward by exact days", () => {
    const schema = z.date().addDays(2);
    expect(schema.parse(new Date("2024-01-30T12:00:00.000Z"))).toEqual(new Date("2024-02-01T12:00:00.000Z"));
    expect(z.date().addDays(-3).parse(new Date("2024-01-02T00:00:00.000Z"))).toEqual(new Date("2023-12-30T00:00:00.000Z"));
  });

  test("handles leap days and year rollover", () => {
    expect(z.date().addDays(1).parse(new Date("2024-02-28T00:00:00.000Z"))).toEqual(new Date("2024-02-29T00:00:00.000Z"));
    expect(z.date().addDays(1).parse(new Date("2023-12-31T00:00:00.000Z"))).toEqual(new Date("2024-01-01T00:00:00.000Z"));
  });

  test("does not mutate the input date", () => {
    const input = new Date("2024-01-01T00:00:00.000Z");
    const output = z.date().addDays(10).parse(input);
    expect(input.toISOString()).toBe("2024-01-01T00:00:00.000Z");
    expect(output.toISOString()).toBe("2024-01-11T00:00:00.000Z");
  });

  test("rejects fractional and non-finite day counts", () => {
    expect(() => z.date().addDays(1.5)).toThrow(RangeError);
    expect(() => z.date().addDays(Number.NaN)).toThrow(RangeError);
    expect(z.date().addDays(1).safeParse("2024-01-01").success).toBe(false);
  });
});
