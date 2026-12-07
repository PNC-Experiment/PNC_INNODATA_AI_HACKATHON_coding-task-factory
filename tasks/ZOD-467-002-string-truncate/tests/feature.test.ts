import { describe, expect, test } from "vitest";
import * as z from "zod/v4";

describe("string truncate feature", () => {
  test("truncates to the requested length", () => {
    const schema = z.string().truncate(5);
    expect(schema.parse("abcdefgh")).toBe("abcde");
    expect(schema.parse("abc")).toBe("abc");
    expect(schema.parse("abcde")).toBe("abcde");
  });

  test("reserves space for the suffix", () => {
    const schema = z.string().truncate(6, "...");
    expect(schema.parse("abcdefghij")).toBe("abc...");
    expect(schema.parse("abc")).toBe("abc");
  });

  test("counts Unicode code points rather than UTF-16 units", () => {
    expect(z.string().truncate(2).parse("😀😀😀")).toBe("😀😀");
    expect(z.string().truncate(3, "…").parse("😀😀😀😀")).toBe("😀😀…");
  });

  test("rejects invalid lengths and suffixes eagerly", () => {
    expect(z.string().truncate(2).parse("abc")).toBe("ab");
    expect(() => z.string().truncate(-1)).toThrow(RangeError);
    expect(() => z.string().truncate(1.5)).toThrow(RangeError);
    expect(() => z.string().truncate(2, "...")).toThrow(RangeError);
  });

  test("runs existing validation before truncating", () => {
    const schema = z.string().min(2).truncate(4);
    expect(schema.parse("abcdef")).toBe("abcd");
    expect(schema.safeParse("a").success).toBe(false);
  });
});
