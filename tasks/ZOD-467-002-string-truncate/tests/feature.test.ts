import { describe, expect, test } from "vitest";
import * as z from "zod/v4";

describe("string truncate feature", () => {
  test("truncates long values to the limit", () => {
    expect(z.string().truncate(5).parse("abcdefgh")).toBe("abcde");
  });

  test("leaves short values untouched", () => {
    expect(z.string().truncate(5).parse("abc")).toBe("abc");
    expect(z.string().truncate(3).parse("abc")).toBe("abc");
  });

  test("counts the suffix inside the length limit", () => {
    expect(z.string().truncate(10, "...").parse("hello world")).toBe("hello w...");
    expect(z.string().truncate(3, "...").parse("abcdef")).toBe("...");
  });

  test("does not split unicode code points", () => {
    expect(z.string().truncate(3, "…").parse("😀😀😀😀")).toBe("😀😀…");
  });

  test("rejects invalid configuration and input", () => {
    expect(() => z.string().truncate(-1)).toThrow(RangeError);
    expect(() => z.string().truncate(1.5)).toThrow(RangeError);
    expect(() => z.string().truncate(2, "abc")).toThrow(RangeError);
    expect(z.string().truncate(2).safeParse(123).success).toBe(false);
  });
});
