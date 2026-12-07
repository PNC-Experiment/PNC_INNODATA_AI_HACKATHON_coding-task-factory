import { describe, expect, test } from "vitest";
import * as z from "zod/v4";

describe("date addDays feature", () => {
  test("adds positive and negative day offsets", () => {
    const base = new Date("2026-01-01T00:00:00.000Z");
    expect(z.date().addDays(1).parse(base).toISOString()).toBe("2026-01-02T00:00:00.000Z");
    expect(z.date().addDays(-1).parse(base).toISOString()).toBe("2025-12-31T00:00:00.000Z");
    expect(z.date().addDays(0).parse(base).toISOString()).toBe(base.toISOString());
  });

  test("handles month and leap-year boundaries", () => {
    const leap = new Date("2024-02-28T12:00:00.000Z");
    expect(z.date().addDays(1).parse(leap).toISOString()).toBe("2024-02-29T12:00:00.000Z");
    expect(z.date().addDays(2).parse(leap).toISOString()).toBe("2024-03-01T12:00:00.000Z");
  });

  test("preserves the time of day and does not mutate the input", () => {
    const input = new Date("2026-05-10T08:30:15.250Z");
    const result = z.date().addDays(3).parse(input);
    expect(result.toISOString()).toBe("2026-05-13T08:30:15.250Z");
    expect(input.toISOString()).toBe("2026-05-10T08:30:15.250Z");
    expect(result).not.toBe(input);
  });

  test("runs existing date validation before shifting", () => {
    const min = new Date("2026-01-01T00:00:00.000Z");
    const schema = z.date().min(min).addDays(1);
    expect(schema.safeParse(new Date("2025-12-31T00:00:00.000Z")).success).toBe(false);
    expect(schema.parse(new Date("2026-01-01T00:00:00.000Z")).toISOString()).toBe(
      "2026-01-02T00:00:00.000Z"
    );
  });

  test("rejects non-integer or non-finite day counts eagerly", () => {
    expect(z.date().addDays(1).parse(new Date("2026-01-01T00:00:00.000Z")).toISOString()).toBe(
      "2026-01-02T00:00:00.000Z"
    );
    expect(() => z.date().addDays(1.5)).toThrow(RangeError);
    expect(() => z.date().addDays(Number.NaN)).toThrow(RangeError);
    expect(() => z.date().addDays(Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });
});
