#!/usr/bin/env python3
import subprocess, pathlib, sys, json

repo = pathlib.Path(sys.argv[1]).resolve()
src = repo / "packages/zod/src/v4/classic/schemas.ts"
out = pathlib.Path("/tmp/opencode/patches")
out.mkdir(parents=True, exist_ok=True)

base = src.read_text()

def patch(name, replacements, check_absent):
    text = base
    if check_absent in text:
        raise SystemExit(f"{name}: feature already present: {check_absent}")
    for old, new in replacements:
        if text.count(old) != 1:
            raise SystemExit(f"{name}: anchor count {text.count(old)} for {old[:60]!r}")
        text = text.replace(old, new)
    src.write_text(text)
    d = subprocess.run(["git", "-C", str(repo), "diff", "--", "packages/zod/src/v4/classic/schemas.ts"],
                       capture_output=True, text=True, check=True).stdout
    (out / f"{name}.patch").write_text(d)
    print(name, "patch bytes", len(d))
    subprocess.run(["git", "-C", str(repo), "checkout", "--", "packages/zod/src/v4/classic/schemas.ts"], check=True)

# 1. number clamp
patch("01-number-clamp", [
 (
"""      finite() {
        return this;
      },""",
"""      clamp(minValue, maxValue) {
        if (typeof minValue !== "number" || typeof maxValue !== "number" || Number.isNaN(minValue) || Number.isNaN(maxValue)) {
          throw new TypeError("clamp bounds must be numbers");
        }
        if (minValue > maxValue) throw new RangeError("clamp minimum must be <= maximum");
        return this.transform((value) => Math.min(maxValue, Math.max(minValue, value)));
      },
      finite() {
        return this;
      },"""
 ),
 (
"""export interface ZodNumber extends _ZodNumber<core.$ZodNumberInternals<number>> {}""",
"""export interface ZodNumber extends _ZodNumber<core.$ZodNumberInternals<number>> {
  clamp(minValue: number, maxValue: number): ZodType<number>;
}"""
 ),
], "clamp(minValue")

# 2. string truncate
patch("02-string-truncate", [
 (
"""      slugify() {
        return this.check(checks.slugify());
      },""",
"""      slugify() {
        return this.check(checks.slugify());
      },
      truncate(maxLength, suffix = "") {
        if (!Number.isInteger(maxLength) || maxLength < 0) {
          throw new RangeError("truncate maxLength must be a non-negative integer");
        }
        if (typeof suffix !== "string") throw new TypeError("truncate suffix must be a string");
        const suffixPoints = [...suffix];
        if (suffixPoints.length > maxLength) {
          throw new RangeError("truncate suffix cannot be longer than maxLength");
        }
        return this.transform((value) => {
          const points = [...value];
          if (points.length <= maxLength) return value;
          return points.slice(0, maxLength - suffixPoints.length).join("") + suffix;
        });
      },"""
 ),
 (
"""export interface _ZodString<T extends core.$ZodStringInternals<unknown> = core.$ZodStringInternals<unknown>>
  extends _ZodType<T> {
  format: string | null;
  minLength: number | null;
  maxLength: number | null;""",
"""export interface _ZodString<T extends core.$ZodStringInternals<unknown> = core.$ZodStringInternals<unknown>>
  extends _ZodType<T> {
  format: string | null;
  minLength: number | null;
  maxLength: number | null;
  truncate(maxLength: number, suffix?: string): ZodType<string>;"""
 ),
], "truncate(maxLength")

# 3. array unique
patch("03-array-unique", [
 (
"""    length(n, params) {
      return this.check(checks.length(n, params));
    },""",
"""    length(n, params) {
      return this.check(checks.length(n, params));
    },
    unique(options) {
      const key = options?.key;
      if (key !== undefined && typeof key !== "function") throw new TypeError("unique key must be a function");
      return this.transform((items) => {
        const seen = new Set();
        const result = [];
        for (const item of items) {
          const identity = key ? key(item) : item;
          if (!seen.has(identity)) {
            seen.add(identity);
            result.push(item);
          }
        }
        return result;
      });
    },"""
 ),
 (
"""  length(len: number, params?: string | core.$ZodCheckLengthEqualsParams): this;

  unwrap(): T;""",
"""  length(len: number, params?: string | core.$ZodCheckLengthEqualsParams): this;
  unique(options?: { key?: (item: core.output<T>) => unknown }): ZodType<core.output<T>[]>;

  unwrap(): T;"""
 ),
], "unique(options)")

# 4. date addDays
patch("04-date-add-days", [
 (
"""    inst.min = (value, params) => inst.check(checks.gte(value, params));
    inst.max = (value, params) => inst.check(checks.lte(value, params));""",
"""    inst.min = (value, params) => inst.check(checks.gte(value, params));
    inst.max = (value, params) => inst.check(checks.lte(value, params));
    inst.addDays = (days) => {
      if (typeof days !== "number" || !Number.isInteger(days) || !Number.isFinite(days)) {
        throw new RangeError("addDays expects a finite integer number of days");
      }
      return inst.transform((value) => new Date(value.getTime() + days * 86_400_000));
    };"""
 ),
 (
"""export interface ZodDate extends _ZodDate<core.$ZodDateInternals<Date>> {}""",
"""export interface ZodDate extends _ZodDate<core.$ZodDateInternals<Date>> {
  addDays(days: number): ZodType<Date>;
}"""
 ),
], "addDays(days")

# 5. map invert
patch("05-map-invert", [
 (
"""  inst.min = (...args) => inst.check(core._minSize(...args));
  inst.nonempty = (params) => inst.check(core._minSize(1, params));
  inst.max = (...args) => inst.check(core._maxSize(...args));
  inst.size = (...args) => inst.check(core._size(...args));
});

export function map""",
"""  inst.min = (...args) => inst.check(core._minSize(...args));
  inst.nonempty = (params) => inst.check(core._minSize(1, params));
  inst.max = (...args) => inst.check(core._maxSize(...args));
  inst.size = (...args) => inst.check(core._size(...args));
  inst.invert = () =>
    inst.transform((input) => {
      const output = new Map();
      for (const [key, value] of input) output.set(value, key);
      return output;
    });
});

export function map"""
 ),
 (
"""  keyType: Key;
  valueType: Value;
  min(minSize: number, params?: string | core.$ZodCheckMinSizeParams): this;
  nonempty(params?: string | core.$ZodCheckMinSizeParams): this;
  max(maxSize: number, params?: string | core.$ZodCheckMaxSizeParams): this;
  size(size: number, params?: string | core.$ZodCheckSizeEqualsParams): this;
}""",
"""  keyType: Key;
  valueType: Value;
  min(minSize: number, params?: string | core.$ZodCheckMinSizeParams): this;
  nonempty(params?: string | core.$ZodCheckMinSizeParams): this;
  max(maxSize: number, params?: string | core.$ZodCheckMaxSizeParams): this;
  size(size: number, params?: string | core.$ZodCheckSizeEqualsParams): this;
  invert(): ZodType<Map<core.output<Value>, core.output<Key>>>;
}"""
 ),
], "invert()")

print("done")
