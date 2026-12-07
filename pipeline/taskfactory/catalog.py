"""Feature template catalog for the zod Coding Task Factory.

Each template describes a *new public API* for zod v4.6.7. The patches are
expressed as exact, unique string replacements against the pinned baseline so
the factory fails loudly if the source ever drifts. Feature tests are written
as Vitest suites that exercise the public API through ``zod/v4``.

The catalog intentionally spans different schema families (number, string,
array, date, map, set) so a seeded selection produces substantively different
tasks rather than cosmetic variants of one feature.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Iterable

from .util import FactoryError


@dataclass(frozen=True)
class Edit:
    old: str
    new: str


@dataclass(frozen=True)
class Template:
    key: str
    task_id: str
    title: str
    family: str
    difficulty: str
    feature_api: str
    p2p_test: str
    absence_markers: tuple[str, ...]
    edits: tuple[Edit, ...]
    feature_test: str
    objective: str
    required_api: str
    acceptance: tuple[str, ...]
    edge_cases: tuple[str, ...]
    mutation_find: str
    mutation_replace: str
    tags: tuple[str, ...] = field(default_factory=tuple)

    @property
    def slug(self) -> str:
        return self.task_id.lower()

    @property
    def description(self) -> str:
        return f"{self.title} ({self.feature_api})"


NUMBER_CLAMP = Template(
    key="number-clamp",
    task_id="ZOD-467-001-number-clamp",
    title="Add Range Clamping to Zod Number Schemas",
    family="number",
    difficulty="medium",
    feature_api="z.number().clamp(min, max)",
    p2p_test="packages/zod/src/v4/classic/tests/number.test.ts",
    absence_markers=("clamp(",),
    edits=(
        Edit(
            old="export interface ZodNumber extends _ZodNumber<core.$ZodNumberInternals<number>> {}",
            new=(
                "export interface ZodNumber extends _ZodNumber<core.$ZodNumberInternals<number>> {\n"
                "  clamp(minValue: number, maxValue: number): ZodType<number>;\n"
                "}"
            ),
        ),
        Edit(
            old=(
                "      step(value, params) {\n"
                "        return this.check(checks.multipleOf(value, params));\n"
                "      },\n"
                "      finite() {"
            ),
            new=(
                "      step(value, params) {\n"
                "        return this.check(checks.multipleOf(value, params));\n"
                "      },\n"
                "      clamp(minValue, maxValue) {\n"
                "        if (\n"
                "          typeof minValue !== \"number\" ||\n"
                "          typeof maxValue !== \"number\" ||\n"
                "          Number.isNaN(minValue) ||\n"
                "          Number.isNaN(maxValue)\n"
                "        ) {\n"
                "          throw new TypeError(\"clamp bounds must be numbers\");\n"
                "        }\n"
                "        if (minValue > maxValue) throw new RangeError(\"clamp minimum must be <= maximum\");\n"
                "        return this.transform((value) => Math.min(maxValue, Math.max(minValue, value)));\n"
                "      },\n"
                "      finite() {"
            ),
        ),
    ),
    feature_test="""import { describe, expect, test } from "vitest";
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
""",
    objective="Add a `clamp(min, max)` method to Zod number schemas that constrains parsed numeric output to an inclusive range.",
    required_api="`clamp(minValue: number, maxValue: number)` is available on `z.number()` schemas and returns a schema that parses to a number.",
    acceptance=(
        "Parsed values below min become min.",
        "Parsed values above max become max.",
        "In-range values are unchanged.",
        "Existing number validation runs before clamping.",
        "min > max throws RangeError at schema construction.",
        "NaN bounds throw TypeError.",
    ),
    edge_cases=(
        "Negative and zero bounds.",
        "Inclusive endpoints.",
        "Repeated parses do not mutate state.",
    ),
    mutation_find="return this.transform((value) => Math.min(maxValue, Math.max(minValue, value)));",
    mutation_replace="return this.transform((value) => value);",
    tags=("number", "range", "transform"),
)


STRING_TRUNCATE = Template(
    key="string-truncate",
    task_id="ZOD-467-002-string-truncate",
    title="Add Unicode-Aware Truncation to Zod String Schemas",
    family="string",
    difficulty="medium",
    feature_api="z.string().truncate(maxLength, suffix?)",
    p2p_test="packages/zod/src/v4/classic/tests/string.test.ts",
    absence_markers=("truncate(",),
    edits=(
        Edit(
            old=(
                "  format: string | null;\n"
                "  minLength: number | null;\n"
                "  maxLength: number | null;\n"
                "\n"
                "  // miscellaneous checks"
            ),
            new=(
                "  format: string | null;\n"
                "  minLength: number | null;\n"
                "  maxLength: number | null;\n"
                "  truncate(maxLength: number, suffix?: string): ZodType<string>;\n"
                "\n"
                "  // miscellaneous checks"
            ),
        ),
        Edit(
            old=(
                "      slugify() {\n"
                "        return this.check(checks.slugify());\n"
                "      },\n"
                "    }\n"
                "  )\n"
                ");"
            ),
            new=(
                "      slugify() {\n"
                "        return this.check(checks.slugify());\n"
                "      },\n"
                "      truncate(maxLength, suffix = \"\") {\n"
                "        if (!Number.isInteger(maxLength) || maxLength < 0) {\n"
                "          throw new RangeError(\"truncate maxLength must be a non-negative integer\");\n"
                "        }\n"
                "        if (typeof suffix !== \"string\") throw new TypeError(\"truncate suffix must be a string\");\n"
                "        const suffixPoints = [...suffix];\n"
                "        if (suffixPoints.length > maxLength) {\n"
                "          throw new RangeError(\"truncate suffix cannot be longer than maxLength\");\n"
                "        }\n"
                "        return this.transform((value) => {\n"
                "          const points = [...value];\n"
                "          if (points.length <= maxLength) return value;\n"
                "          return points.slice(0, maxLength - suffixPoints.length).join(\"\") + suffix;\n"
                "        });\n"
                "      },\n"
                "    }\n"
                "  )\n"
                ");"
            ),
        ),
    ),
    feature_test="""import { describe, expect, test } from "vitest";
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
""",
    objective="Add a `truncate(maxLength, suffix?)` method to Zod string schemas that shortens parsed strings without splitting Unicode code points and optionally appends a suffix.",
    required_api="`truncate(maxLength: number, suffix?: string)` is available on `z.string()` schemas and returns a schema that parses to a string.",
    acceptance=(
        "Strings longer than maxLength are cut to at most maxLength code points.",
        "The suffix is included inside the maxLength budget.",
        "Strings at or below maxLength are returned unchanged.",
        "Unicode code points (including surrogate pairs) are never split.",
        "Existing string validation runs before truncation.",
        "Invalid maxLength or an oversized suffix throws at schema construction.",
    ),
    edge_cases=(
        "Empty strings and empty suffixes.",
        "A suffix equal to maxLength.",
        "Emoji and multi-byte characters.",
        "maxLength of zero.",
    ),
    mutation_find="          return points.slice(0, maxLength - suffixPoints.length).join(\"\") + suffix;",
    mutation_replace="          return value;",
    tags=("string", "unicode", "transform"),
)


ARRAY_UNIQUE = Template(
    key="array-unique",
    task_id="ZOD-467-003-array-unique",
    title="Add Stable Deduplication to Zod Array Schemas",
    family="array",
    difficulty="medium",
    feature_api="z.array(...).unique({ key? })",
    p2p_test="packages/zod/src/v4/classic/tests/array.test.ts",
    absence_markers=("unique(",),
    edits=(
        Edit(
            old=(
                "  max(maxLength: number, params?: string | core.$ZodCheckMaxLengthParams): this;\n"
                "  length(len: number, params?: string | core.$ZodCheckLengthEqualsParams): this;\n"
                "\n"
                "  unwrap(): T;"
            ),
            new=(
                "  max(maxLength: number, params?: string | core.$ZodCheckMaxLengthParams): this;\n"
                "  length(len: number, params?: string | core.$ZodCheckLengthEqualsParams): this;\n"
                "  unique(options?: { key?: (item: core.output<T>) => unknown }): ZodType<core.output<T>[]>;\n"
                "\n"
                "  unwrap(): T;"
            ),
        ),
        Edit(
            old=(
                "    length(n, params) {\n"
                "      return this.check(checks.length(n, params));\n"
                "    },\n"
                "    unwrap() {"
            ),
            new=(
                "    length(n, params) {\n"
                "      return this.check(checks.length(n, params));\n"
                "    },\n"
                "    unique(options) {\n"
                "      const key = options?.key;\n"
                "      if (key !== undefined && typeof key !== \"function\") {\n"
                "        throw new TypeError(\"unique key must be a function\");\n"
                "      }\n"
                "      return this.transform((items) => {\n"
                "        const seen = new Set();\n"
                "        const result = [];\n"
                "        for (const item of items) {\n"
                "          const identity = key ? key(item) : item;\n"
                "          if (!seen.has(identity)) {\n"
                "            seen.add(identity);\n"
                "            result.push(item);\n"
                "          }\n"
                "        }\n"
                "        return result;\n"
                "      });\n"
                "    },\n"
                "    unwrap() {"
            ),
        ),
    ),
    feature_test="""import { describe, expect, test } from "vitest";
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
""",
    objective="Add a `unique(options?)` method to Zod array schemas that removes duplicate parsed elements while preserving first-seen order, with optional custom identity extraction.",
    required_api="`unique(options?: { key?: (item) => unknown })` is available on `z.array(...)` schemas and returns a schema that parses to an array.",
    acceptance=(
        "Duplicate elements are removed.",
        "First-seen order is preserved.",
        "An optional key function controls identity.",
        "NaN values are deduplicated consistently.",
        "Existing array element validation runs before deduplication.",
        "A non-function key throws TypeError at schema construction.",
    ),
    edge_cases=(
        "Empty arrays.",
        "All elements equal.",
        "Objects with equal content but distinct references.",
        "NaN and mixed primitive types.",
    ),
    mutation_find=(
        "          const identity = key ? key(item) : item;\n"
        "          if (!seen.has(identity)) {\n"
        "            seen.add(identity);\n"
        "            result.push(item);\n"
        "          }"
    ),
    mutation_replace="          result.push(item);",
    tags=("array", "deduplication", "transform"),
)


DATE_ADD_DAYS = Template(
    key="date-add-days",
    task_id="ZOD-467-004-date-add-days",
    title="Add Day Offsets to Zod Date Schemas",
    family="date",
    difficulty="medium",
    feature_api="z.date().addDays(days)",
    p2p_test="packages/zod/src/v4/classic/tests/date.test.ts",
    absence_markers=("addDays(",),
    edits=(
        Edit(
            old="export interface ZodDate extends _ZodDate<core.$ZodDateInternals<Date>> {}",
            new=(
                "export interface ZodDate extends _ZodDate<core.$ZodDateInternals<Date>> {\n"
                "  addDays(days: number): ZodType<Date>;\n"
                "}"
            ),
        ),
        Edit(
            old=(
                "    inst.min = (value, params) => inst.check(checks.gte(value, params));\n"
                "    inst.max = (value, params) => inst.check(checks.lte(value, params));\n"
                "  },"
            ),
            new=(
                "    inst.min = (value, params) => inst.check(checks.gte(value, params));\n"
                "    inst.max = (value, params) => inst.check(checks.lte(value, params));\n"
                "    inst.addDays = (days) => {\n"
                "      if (typeof days !== \"number\" || !Number.isInteger(days) || !Number.isFinite(days)) {\n"
                "        throw new RangeError(\"addDays expects a finite integer number of days\");\n"
                "      }\n"
                "      return inst.transform((value) => new Date(value.getTime() + days * 86_400_000));\n"
                "    };\n"
                "  },"
            ),
        ),
    ),
    feature_test="""import { describe, expect, test } from "vitest";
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
""",
    objective="Add an `addDays(days)` method to Zod date schemas that returns a new date shifted by a whole number of days.",
    required_api="`addDays(days: number)` is available on `z.date()` schemas and returns a schema that parses to a `Date`.",
    acceptance=(
        "Positive and negative integer day offsets shift the date correctly.",
        "The time of day is preserved.",
        "Month, year and leap-year boundaries are handled by the Date API.",
        "The input Date instance is not mutated.",
        "Existing date validation runs before the shift.",
        "Non-integer or non-finite offsets throw RangeError at schema construction.",
    ),
    edge_cases=(
        "Leap day transitions.",
        "Zero offset.",
        "Negative offsets across year boundaries.",
        "Dates with milliseconds.",
    ),
    mutation_find="      return inst.transform((value) => new Date(value.getTime() + days * 86_400_000));",
    mutation_replace="      return inst.transform((value) => new Date(value.getTime()));",
    tags=("date", "time", "transform"),
)


MAP_INVERT = Template(
    key="map-invert",
    task_id="ZOD-467-005-map-invert",
    title="Add Key/Value Inversion to Zod Map Schemas",
    family="map",
    difficulty="medium",
    feature_api="z.map(...).invert()",
    p2p_test="packages/zod/src/v4/classic/tests/map.test.ts",
    absence_markers=("invert(",),
    edits=(
        Edit(
            old=(
                "  max(maxSize: number, params?: string | core.$ZodCheckMaxSizeParams): this;\n"
                "  size(size: number, params?: string | core.$ZodCheckSizeEqualsParams): this;\n"
                "}\n"
                "export const ZodMap: core.$constructor<ZodMap>"
            ),
            new=(
                "  max(maxSize: number, params?: string | core.$ZodCheckMaxSizeParams): this;\n"
                "  size(size: number, params?: string | core.$ZodCheckSizeEqualsParams): this;\n"
                "  invert(): ZodType<Map<core.output<Value>, core.output<Key>>>;\n"
                "}\n"
                "export const ZodMap: core.$constructor<ZodMap>"
            ),
        ),
        Edit(
            old=(
                "  inst.max = (...args) => inst.check(core._maxSize(...args));\n"
                "  inst.size = (...args) => inst.check(core._size(...args));\n"
                "});\n"
                "\n"
                "export function map<Key extends core.SomeType, Value extends core.SomeType>("
            ),
            new=(
                "  inst.max = (...args) => inst.check(core._maxSize(...args));\n"
                "  inst.size = (...args) => inst.check(core._size(...args));\n"
                "  inst.invert = () =>\n"
                "    inst.transform((input) => {\n"
                "      const output = new Map();\n"
                "      for (const [key, value] of input) output.set(value, key);\n"
                "      return output;\n"
                "    });\n"
                "});\n"
                "\n"
                "export function map<Key extends core.SomeType, Value extends core.SomeType>("
            ),
        ),
    ),
    feature_test="""import { describe, expect, test } from "vitest";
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
""",
    objective="Add an `invert()` method to Zod map schemas that swaps keys and values after validation, keeping the last key for duplicate values.",
    required_api="`invert()` is available on `z.map(keySchema, valueSchema)` schemas and returns a schema that parses to `Map<value, key>`.",
    acceptance=(
        "Every key/value pair is swapped.",
        "The output is a Map instance.",
        "For duplicate values, the last source key wins.",
        "Empty maps produce empty maps.",
        "Existing key and value validation runs before inversion.",
        "Invalid input fails validation instead of throwing during inversion.",
    ),
    edge_cases=(
        "Boolean and numeric keys after inversion.",
        "Duplicate values.",
        "Empty maps.",
        "Non-Map input.",
    ),
    mutation_find="      for (const [key, value] of input) output.set(value, key);",
    mutation_replace="      for (const [key, value] of input) output.set(key, value);",
    tags=("map", "collections", "transform"),
)


STRING_COLLAPSE_WHITESPACE = Template(
    key="string-collapse-whitespace",
    task_id="ZOD-467-006-string-collapse-whitespace",
    title="Add Whitespace Collapsing to Zod String Schemas",
    family="string",
    difficulty="easy",
    feature_api="z.string().collapseWhitespace()",
    p2p_test="packages/zod/src/v4/classic/tests/string.test.ts",
    absence_markers=("collapseWhitespace",),
    edits=(
        Edit(
            old=(
                "  // transforms\n"
                "  trim(): this;"
            ),
            new=(
                "  // transforms\n"
                "  trim(): this;\n"
                "  collapseWhitespace(): ZodType<string>;"
            ),
        ),
        Edit(
            old=(
                "      slugify() {\n"
                "        return this.check(checks.slugify());\n"
                "      },\n"
                "    }\n"
                "  )\n"
                ");"
            ),
            new=(
                "      slugify() {\n"
                "        return this.check(checks.slugify());\n"
                "      },\n"
                "      collapseWhitespace() {\n"
                "        return this.transform((value) => value.replace(/\\s+/gu, \" \").trim());\n"
                "      },\n"
                "    }\n"
                "  )\n"
                ");"
            ),
        ),
    ),
    feature_test="""import { describe, expect, test } from "vitest";
import * as z from "zod/v4";

describe("string collapseWhitespace feature", () => {
  test("collapses runs of whitespace to single spaces", () => {
    const schema = z.string().collapseWhitespace();
    expect(schema.parse("  hello \\n\\t world  ")).toBe("hello world");
    expect(schema.parse("one\\n\\ntwo")).toBe("one two");
  });

  test("handles empty and whitespace-only strings", () => {
    const schema = z.string().collapseWhitespace();
    expect(schema.parse("")).toBe("");
    expect(schema.parse(" \\t\\n ")).toBe("");
  });

  test("handles Unicode whitespace without splitting surrogate pairs", () => {
    const schema = z.string().collapseWhitespace();
    expect(schema.parse("a\\u00a0\\u00a0b")).toBe("a b");
    expect(schema.parse("  \\u{1F600}  ")).toBe("\\u{1F600}");
  });

  test("runs existing validation before collapsing", () => {
    const schema = z.string().min(5).collapseWhitespace();
    expect(schema.parse("  hi  ")).toBe("hi");
    expect(schema.safeParse(" hi ").success).toBe(false);
  });
});
""",
    objective="Add a `collapseWhitespace()` method to Zod string schemas that trims the string and replaces every run of Unicode whitespace with a single ASCII space.",
    required_api="`collapseWhitespace()` is available on `z.string()` schemas and returns a schema that parses to a string.",
    acceptance=(
        "Leading and trailing whitespace is removed.",
        "Internal whitespace runs become one space.",
        "Empty and whitespace-only strings become the empty string.",
        "Unicode whitespace is recognized.",
        "Surrogate pairs and other code points are preserved.",
        "Existing string validation runs before collapsing.",
    ),
    edge_cases=(
        "Newlines, tabs and non-breaking spaces.",
        "Emoji with surrounding spaces.",
        "Strings that are already collapsed.",
        "Validation applied to the raw input.",
    ),
    mutation_find="        return this.transform((value) => value.replace(/\\s+/gu, \" \").trim());",
    mutation_replace="        return this.transform((value) => value);",
    tags=("string", "whitespace", "transform"),
)


ARRAY_CHUNK = Template(
    key="array-chunk",
    task_id="ZOD-467-007-array-chunk",
    title="Add Chunking to Zod Array Schemas",
    family="array",
    difficulty="easy",
    feature_api="z.array(...).chunk(size)",
    p2p_test="packages/zod/src/v4/classic/tests/array.test.ts",
    absence_markers=("chunk(",),
    edits=(
        Edit(
            old=(
                "  max(maxLength: number, params?: string | core.$ZodCheckMaxLengthParams): this;\n"
                "  length(len: number, params?: string | core.$ZodCheckLengthEqualsParams): this;\n"
                "\n"
                "  unwrap(): T;"
            ),
            new=(
                "  max(maxLength: number, params?: string | core.$ZodCheckMaxLengthParams): this;\n"
                "  length(len: number, params?: string | core.$ZodCheckLengthEqualsParams): this;\n"
                "  chunk(size: number): ZodType<core.output<T>[][]>;\n"
                "\n"
                "  unwrap(): T;"
            ),
        ),
        Edit(
            old=(
                "    length(n, params) {\n"
                "      return this.check(checks.length(n, params));\n"
                "    },\n"
                "    unwrap() {"
            ),
            new=(
                "    length(n, params) {\n"
                "      return this.check(checks.length(n, params));\n"
                "    },\n"
                "    chunk(size) {\n"
                "      if (!Number.isInteger(size) || size < 1) {\n"
                "        throw new RangeError(\"chunk size must be a positive integer\");\n"
                "      }\n"
                "      return this.transform((items) => {\n"
                "        const chunks = [];\n"
                "        for (let index = 0; index < items.length; index += size) {\n"
                "          chunks.push(items.slice(index, index + size));\n"
                "        }\n"
                "        return chunks;\n"
                "      });\n"
                "    },\n"
                "    unwrap() {"
            ),
        ),
    ),
    feature_test="""import { describe, expect, test } from "vitest";
import * as z from "zod/v4";

describe("array chunk feature", () => {
  test("splits arrays into fixed-size chunks", () => {
    const schema = z.array(z.number()).chunk(2);
    expect(schema.parse([1, 2, 3, 4, 5])).toEqual([[1, 2], [3, 4], [5]]);
    expect(schema.parse([])).toEqual([]);
  });

  test("supports chunk size one and larger than the input", () => {
    expect(z.array(z.string()).chunk(1).parse(["a", "b"])).toEqual([["a"], ["b"]]);
    expect(z.array(z.number()).chunk(10).parse([1, 2])).toEqual([[1, 2]]);
  });

  test("supports exact multiples without an empty trailing chunk", () => {
    expect(z.array(z.number()).chunk(3).parse([1, 2, 3, 4, 5, 6])).toEqual([
      [1, 2, 3],
      [4, 5, 6],
    ]);
  });

  test("rejects invalid chunk sizes eagerly", () => {
    expect(z.array(z.number()).chunk(2).parse([1, 2, 3])).toEqual([[1, 2], [3]]);
    expect(() => z.array(z.number()).chunk(0)).toThrow(RangeError);
    expect(() => z.array(z.number()).chunk(-1)).toThrow(RangeError);
    expect(() => z.array(z.number()).chunk(1.5)).toThrow(RangeError);
  });

  test("validates array elements before chunking", () => {
    const schema = z.array(z.number()).chunk(2);
    expect(schema.safeParse([1, "x"]).success).toBe(false);
    expect(schema.parse([1, 2, 3])).toEqual([[1, 2], [3]]);
  });
});
""",
    objective="Add a `chunk(size)` method to Zod array schemas that groups parsed elements into consecutive arrays of at most `size` elements.",
    required_api="`chunk(size: number)` is available on `z.array(...)` schemas and returns a schema that parses to an array of arrays.",
    acceptance=(
        "The output is an array of consecutive chunks.",
        "Every chunk except possibly the last has exactly size elements.",
        "An empty input produces an empty array.",
        "Exact multiples do not produce an empty trailing chunk.",
        "Existing array element validation runs before chunking.",
        "Zero, negative, or non-integer sizes throw RangeError at schema construction.",
    ),
    edge_cases=(
        "Chunk size larger than the array.",
        "Chunk size one.",
        "Exact multiples.",
        "Empty arrays.",
    ),
    mutation_find="        for (let index = 0; index < items.length; index += size) {",
    mutation_replace="        for (let index = 0; index < 1; index += size) {",
    tags=("array", "grouping", "transform"),
)


STRING_MASK_SENSITIVE = Template(
    key="string-mask-sensitive",
    task_id="ZOD-467-008-string-mask-sensitive",
    title="Add Sensitive-Value Masking to Zod String Schemas",
    family="string",
    difficulty="medium",
    feature_api="z.string().maskSensitive({ keepStart, keepEnd, mask })",
    p2p_test="packages/zod/src/v4/classic/tests/string.test.ts",
    absence_markers=("maskSensitive",),
    edits=(
        Edit(
            old=(
                "  // transforms\n"
                "  trim(): this;"
            ),
            new=(
                "  // transforms\n"
                "  trim(): this;\n"
                "  maskSensitive(options?: { keepStart?: number; keepEnd?: number; mask?: string }): ZodType<string>;"
            ),
        ),
        Edit(
            old=(
                "      slugify() {\n"
                "        return this.check(checks.slugify());\n"
                "      },\n"
                "    }\n"
                "  )\n"
                ");"
            ),
            new=(
                "      slugify() {\n"
                "        return this.check(checks.slugify());\n"
                "      },\n"
                "      maskSensitive(options = {}) {\n"
                "        const { keepStart = 0, keepEnd = 0, mask = \"*\" } = options;\n"
                "        if (!Number.isInteger(keepStart) || keepStart < 0) {\n"
                "          throw new RangeError(\"keepStart must be a non-negative integer\");\n"
                "        }\n"
                "        if (!Number.isInteger(keepEnd) || keepEnd < 0) {\n"
                "          throw new RangeError(\"keepEnd must be a non-negative integer\");\n"
                "        }\n"
                "        if (typeof mask !== \"string\" || mask.length === 0) {\n"
                "          throw new TypeError(\"mask must be a non-empty string\");\n"
                "        }\n"
                "        const maskPoints = [...mask];\n"
                "        return this.transform((value) => {\n"
                "          const points = [...value];\n"
                "          if (points.length <= keepStart + keepEnd) return value;\n"
                "          const maskLength = points.length - keepStart - keepEnd;\n"
                "          const masked = Array.from({ length: maskLength }, (_, index) =>\n"
                "            maskPoints[index % maskPoints.length]\n"
                "          ).join(\"\");\n"
                "          return points.slice(0, keepStart).join(\"\") + masked + points.slice(points.length - keepEnd).join(\"\");\n"
                "        });\n"
                "      },\n"
                "    }\n"
                "  )\n"
                ");"
            ),
        ),
    ),
    feature_test="""import { describe, expect, test } from "vitest";
import * as z from "zod/v4";

describe("string maskSensitive feature", () => {
  test("masks the middle of sensitive values", () => {
    const schema = z.string().maskSensitive({ keepStart: 2, keepEnd: 2 });
    expect(schema.parse("4111111111111234")).toBe("41" + "*".repeat(12) + "34");
  });

  test("uses a custom mask and handles short values", () => {
    const schema = z.string().maskSensitive({ keepStart: 1, keepEnd: 1, mask: "#" });
    expect(schema.parse("abcde")).toBe("a###e");
    expect(schema.parse("ab")).toBe("ab");
  });

  test("handles Unicode code points", () => {
    const schema = z.string().maskSensitive({ keepStart: 1, keepEnd: 1 });
    expect(schema.parse("😀secret😀")).toBe("😀" + "*".repeat(6) + "😀");
  });

  test("repeats multi-character masks to cover the value", () => {
    const schema = z.string().maskSensitive({ keepStart: 1, keepEnd: 1, mask: "xy" });
    expect(schema.parse("abcde")).toBe("axyxe");
  });

  test("rejects invalid options eagerly", () => {
    expect(z.string().maskSensitive({ keepStart: 1, keepEnd: 1 }).parse("abc")).toBe("a*c");
    expect(() => z.string().maskSensitive({ keepStart: -1 })).toThrow(RangeError);
    expect(() => z.string().maskSensitive({ keepEnd: 1.5 })).toThrow(RangeError);
    expect(() => z.string().maskSensitive({ mask: "" })).toThrow(TypeError);
  });

  test("runs existing validation before masking", () => {
    const schema = z.string().min(6).maskSensitive({ keepStart: 1, keepEnd: 1 });
    expect(schema.parse("secret!")).toBe("s*****!");
    expect(schema.safeParse("short").success).toBe(false);
  });
});
""",
    objective="Add a `maskSensitive(options?)` method to Zod string schemas that masks the middle of a value while preserving a configurable prefix and suffix.",
    required_api="`maskSensitive(options?: { keepStart?: number; keepEnd?: number; mask?: string })` is available on `z.string()` schemas and returns a schema that parses to a string.",
    acceptance=(
        "The first keepStart and last keepEnd code points are preserved.",
        "The middle is replaced with the mask string repeated as needed.",
        "Values shorter than or equal to keepStart + keepEnd are returned unchanged.",
        "The default mask is a single asterisk.",
        "Unicode code points are never split.",
        "Invalid options throw RangeError/TypeError at schema construction.",
        "Existing string validation runs before masking.",
    ),
    edge_cases=(
        "Empty strings and short values.",
        "Multi-character masks.",
        "Emoji and other surrogate pairs.",
        "Zero keepStart or keepEnd.",
    ),
    mutation_find="          return points.slice(0, keepStart).join(\"\") + masked + points.slice(points.length - keepEnd).join(\"\");",
    mutation_replace="          return value;",
    tags=("string", "privacy", "transform"),
)


SET_DIFFERENCE = Template(
    key="set-difference",
    task_id="ZOD-467-009-set-difference",
    title="Add Set Difference to Zod Set Schemas",
    family="set",
    difficulty="medium",
    feature_api="z.set(...).difference(other)",
    p2p_test="packages/zod/src/v4/classic/tests/set.test.ts",
    absence_markers=("difference(",),
    edits=(
        Edit(
            old=(
                "  max(maxSize: number, params?: string | core.$ZodCheckMaxSizeParams): this;\n"
                "  size(size: number, params?: string | core.$ZodCheckSizeEqualsParams): this;\n"
                "}\n"
                "export const ZodSet"
            ),
            new=(
                "  max(maxSize: number, params?: string | core.$ZodCheckMaxSizeParams): this;\n"
                "  size(size: number, params?: string | core.$ZodCheckSizeEqualsParams): this;\n"
                "  difference(other: Set<core.output<T>>): ZodType<Set<core.output<T>>>;\n"
                "}\n"
                "export const ZodSet"
            ),
        ),
        Edit(
            old=(
                "  inst.max = (...args) => inst.check(core._maxSize(...args));\n"
                "  inst.size = (...args) => inst.check(core._size(...args));\n"
                "});\n"
                "\n"
                "export function set<Value extends core.SomeType>("
            ),
            new=(
                "  inst.max = (...args) => inst.check(core._maxSize(...args));\n"
                "  inst.size = (...args) => inst.check(core._size(...args));\n"
                "  inst.difference = (other) => {\n"
                "    if (!(other instanceof Set)) throw new TypeError(\"difference expects a Set\");\n"
                "    return inst.transform((value) => {\n"
                "      const result = new Set();\n"
                "      for (const item of value) {\n"
                "        if (!other.has(item)) result.add(item);\n"
                "      }\n"
                "      return result;\n"
                "    });\n"
                "  };\n"
                "});\n"
                "\n"
                "export function set<Value extends core.SomeType>("
            ),
        ),
    ),
    feature_test="""import { describe, expect, test } from "vitest";
import * as z from "zod/v4";

describe("set difference feature", () => {
  test("removes values present in the other set", () => {
    const schema = z.set(z.number()).difference(new Set([2, 4]));
    const result = schema.parse(new Set([1, 2, 3, 4]));
    expect(result).toBeInstanceOf(Set);
    expect([...result]).toEqual([1, 3]);
  });

  test("supports empty sets and non-overlapping values", () => {
    expect(z.set(z.string()).difference(new Set()).parse(new Set(["a"])).size).toBe(1);
    expect(z.set(z.string()).difference(new Set(["x"])).parse(new Set(["a"])).size).toBe(1);
    expect(z.set(z.string()).difference(new Set(["a"])).parse(new Set(["a"])).size).toBe(0);
  });

  test("validates set elements before differencing", () => {
    const schema = z.set(z.number()).difference(new Set([2]));
    expect(schema.safeParse(new Set([1, "x"])).success).toBe(false);
    expect([...schema.parse(new Set([1, 2]))]).toEqual([1]);
  });

  test("rejects a non-set argument eagerly", () => {
    expect([...z.set(z.number()).difference(new Set([2])).parse(new Set([1, 2]))]).toEqual([1]);
    expect(() => z.set(z.number()).difference([1] as any)).toThrow(TypeError);
  });
});
""",
    objective="Add a `difference(other)` method to Zod set schemas that removes every parsed element present in another Set.",
    required_api="`difference(other: Set<value>)` is available on `z.set(...)` schemas and returns a schema that parses to a Set.",
    acceptance=(
        "Elements present in the other set are removed.",
        "Elements absent from the other set are preserved.",
        "The output is a Set instance.",
        "Empty and non-overlapping inputs behave correctly.",
        "Existing set element validation runs before differencing.",
        "A non-Set argument throws TypeError at schema construction.",
    ),
    edge_cases=(
        "Empty source and other sets.",
        "Complete overlap and no overlap.",
        "Values of non-string types.",
        "Invalid elements in the source set.",
    ),
    mutation_find="        if (!other.has(item)) result.add(item);",
    mutation_replace="        result.add(item);",
    tags=("set", "collections", "algebra"),
)


CATALOG: tuple[Template, ...] = (
    NUMBER_CLAMP,
    STRING_TRUNCATE,
    ARRAY_UNIQUE,
    DATE_ADD_DAYS,
    MAP_INVERT,
    STRING_COLLAPSE_WHITESPACE,
    ARRAY_CHUNK,
    STRING_MASK_SENSITIVE,
    SET_DIFFERENCE,
)

FAMILIES: tuple[str, ...] = tuple(dict.fromkeys(template.family for template in CATALOG))
ALLOWED_TAGS = {tag for template in CATALOG for tag in template.tags}


def by_key() -> dict[str, Template]:
    return {template.key: template for template in CATALOG}


def by_id() -> dict[str, Template]:
    return {template.task_id: template for template in CATALOG}


def resolve_templates(keys: Iterable[str] | None) -> list[Template]:
    if not keys:
        return list(CATALOG)
    lookup = by_key()
    resolved: list[Template] = []
    for key in keys:
        key = key.strip()
        if not key:
            continue
        if key in lookup:
            resolved.append(lookup[key])
            continue
        id_lookup = by_id()
        if key in id_lookup:
            resolved.append(id_lookup[key])
            continue
        raise FactoryError(f"Unknown template '{key}'. Choose from: {', '.join(sorted(lookup))}")
    return resolved


def select_templates(count: int, seed: str | None, keys: Iterable[str] | None) -> list[Template]:
    import random

    if count < 1:
        raise FactoryError("--count must be at least 1")

    pool = resolve_templates(keys)
    if seed:
        random.Random(seed).shuffle(pool)

    selected: list[Template] = []
    used_families: set[str] = set()
    for template in pool:
        if len(selected) >= count:
            break
        if template.family in used_families:
            continue
        selected.append(template)
        used_families.add(template.family)
    if len(selected) < count:
        for template in pool:
            if len(selected) >= count:
                break
            if template not in selected:
                selected.append(template)
    if len(selected) < count:
        raise FactoryError(f"Requested {count} tasks but only {len(pool)} templates are available")
    return selected
