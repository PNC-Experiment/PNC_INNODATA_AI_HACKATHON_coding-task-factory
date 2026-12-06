#!/usr/bin/env python3
import json, pathlib, shutil, stat, subprocess, textwrap

ROOT = pathlib.Path("/home/aidev/iboxed/Innodata/HACKATHON_FINAL")
REPO = ROOT / "upstream/zod"
TASKS = ROOT / "tasks"
PATCHES = pathlib.Path("/tmp/opencode/patches")
TESTS = pathlib.Path("/tmp/opencode/tests")
COMMIT = "b500a2ee95134f81d74da7911d7378dd2853d042"
TAG = "v4.6.7"
REPO_URL = "https://github.com/colinhacks/zod"
LICENSE = "MIT"

tasks = [
 dict(id="ZOD-467-001-number-clamp", title="Add Range Clamping to Zod Number Schemas",
      patch="01-number-clamp.patch", test="number-clamp.test.ts", p2p="number",
      module="packages/zod/src/v4/classic/schemas.ts",
      objective="Add a `clamp(min, max)` method to Zod number schemas that constrains parsed numeric output to an inclusive range.",
      behavior="Calling `z.number().clamp(min, max)` returns a schema whose parsed output is `Math.min(max, Math.max(min, value))`. Existing checks such as `.int()`, `.min()` and `.max()` still run against the input before clamping. Bounds must be numbers and `min <= max`; invalid bounds fail eagerly when the schema is built.",
      api="`clamp(minValue: number, maxValue: number)` is available on `z.number()` schemas and returns a schema that parses to a number.",
      criteria=["Parsed values below min become min.", "Parsed values above max become max.", "In-range values are unchanged.", "Existing number validation runs before clamping.", "min > max throws RangeError at schema construction.", "NaN bounds throw TypeError."],
      edges=["Negative and zero bounds.", "Inclusive endpoints.", "Repeated parses do not mutate state."]),
 dict(id="ZOD-467-002-string-truncate", title="Add Unicode-Aware String Truncation with Suffix Support",
      patch="02-string-truncate.patch", test="string-truncate.test.ts", p2p="string",
      module="packages/zod/src/v4/classic/schemas.ts",
      objective="Add a `truncate(maxLength, suffix?)` method to Zod string schemas that shortens parsed strings without splitting Unicode code points.",
      behavior="The result contains at most `maxLength` Unicode code points. When truncation is needed, the suffix is appended and its code points count toward the limit. Strings already within the limit are returned unchanged. `maxLength` must be a non-negative integer, the suffix must be a string, and the suffix must fit inside `maxLength`.",
      api="`truncate(maxLength: number, suffix?: string)` is available on `z.string()` schemas and returns a schema that parses to a string.",
      criteria=["Long strings are shortened to at most maxLength code points.", "The suffix is included within the limit.", "Short strings are unchanged.", "Emoji and other surrogate-pair characters are never split.", "Negative or fractional limits throw RangeError.", "A suffix longer than the limit throws RangeError."],
      edges=["Empty suffix.", "Suffix exactly equal to the limit.", "Input with astral Unicode characters."]),
 dict(id="ZOD-467-003-array-unique", title="Add Stable Array Deduplication with Custom Key Selector",
      patch="03-array-unique.patch", test="array-unique.test.ts", p2p="array",
      module="packages/zod/src/v4/classic/schemas.ts",
      objective="Add a `unique(options?)` method to Zod array schemas that removes duplicate parsed items while preserving first-occurrence order.",
      behavior="By default items are compared with `Set` SameValueZero semantics. An optional `key` function maps each parsed item to an identity value. The first item for each identity is retained. The input array is never mutated. Item validation runs before deduplication.",
      api="`unique(options?: { key?: (item) => unknown })` is available on `z.array(...)` schemas and returns a schema with the same element type.",
      criteria=["Duplicates are removed and first-occurrence order is preserved.", "A custom key selector controls identity.", "Empty arrays parse to empty arrays.", "Parsed input is not mutated.", "Invalid items still fail validation.", "A non-function key throws TypeError."],
      edges=["Duplicate object items with distinct identities.", "Empty arrays.", "Mixed primitive arrays."]),
 dict(id="ZOD-467-004-date-add-days", title="Add Immutable Day Arithmetic to Zod Date Schemas",
      patch="04-date-add-days.patch", test="date-add-days.test.ts", p2p="date",
      module="packages/zod/src/v4/classic/schemas.ts",
      objective="Add an `addDays(days)` method to Zod date schemas that shifts parsed dates by an exact number of 24-hour periods.",
      behavior="The method returns a schema that produces a new `Date` shifted by `days * 86_400_000` milliseconds. The original input Date object is never mutated. `days` must be a finite integer; otherwise schema construction throws RangeError. Existing date validation still applies to the input.",
      api="`addDays(days: number)` is available on `z.date()` schemas and returns a schema that parses to a Date.",
      criteria=["Positive and negative integer shifts produce the correct instant.", "Month, year and leap-day rollovers work.", "Input Date objects are not mutated.", "Fractional, NaN and infinite day counts throw RangeError.", "Non-Date inputs still fail validation."],
      edges=["Leap day 2024-02-29.", "Year rollover.", "Zero days."]),
 dict(id="ZOD-467-005-map-invert", title="Add Map Key-Value Inversion to Zod Map Schemas",
      patch="05-map-invert.patch", test="map-invert.test.ts", p2p="map",
      module="packages/zod/src/v4/classic/schemas.ts",
      objective="Add an `invert()` method to Zod map schemas that swaps parsed map keys and values.",
      behavior="The returned schema parses a Map into a new Map whose keys are the original values and whose values are the original keys. If several entries share a value, the last entry wins, matching normal Map insertion semantics. Source keys and values are validated before inversion.",
      api="`invert()` is available on `z.map(keySchema, valueSchema)` schemas and returns a schema that parses to a Map with swapped key and value types.",
      criteria=["Keys and values are swapped.", "Duplicate values keep the last key.", "Empty maps invert to empty maps.", "Non-string key and value types are supported.", "Invalid source maps still fail validation."],
      edges=["Duplicate values.", "Boolean and numeric keys.", "Empty map."]),
]

def write(path, content):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(content)

def chmodx(path):
    path.chmod(path.stat().st_mode | stat.S_IXUSR | stat.S_IXGRP | stat.S_IXOTH)

def toml_str(s):
    return json.dumps(s)

# tarball of exact baseline
tarball = ROOT / "baseline-zod-v4.6.7.tar.gz"
subprocess.run(["git", "-C", str(REPO), "archive", "--format=tar.gz", "--prefix=zod/", COMMIT, "-o", str(tarball)], check=True)

for t in tasks:
    d = TASKS / t["id"]
    if d.exists(): shutil.rmtree(d)
    (d / "solution").mkdir(parents=True)
    (d / "tests").mkdir(parents=True)
    (d / "environment").mkdir(parents=True)

    write(d / "task.toml", f'''schema_version = "1.4"

[task]
name = "innodata/{t["id"].lower()}"
version = "1.0.0"
description = {toml_str(t["title"])}
authors = [{{ name = "PNC G-Colab", email = "pncgcolab@gmail.com" }}]
keywords = ["zod", "typescript", "feature-development", "harbor"]

[metadata]
repo_url = {toml_str(REPO_URL)}
repo_tag = "{TAG}"
base_commit = "{COMMIT}"
repo_version = "4.6.7"
license = "{LICENSE}"
task_kind = "feature-development"
source_module = {toml_str(t["module"])}
baseline_archive_sha256 = "PENDING"

[environment]
build_timeout_sec = 1800.0
cpus = 2
memory_mb = 4096
network_mode = "no-network"

[agent]
timeout_sec = 1800.0

[verifier]
timeout_sec = 900.0
network_mode = "no-network"

[solution]
env = {{}}
''')

    criteria = "\n".join(f"- {c}" for c in t["criteria"])
    edges = "\n".join(f"- {e}" for e in t["edges"])
    write(d / "instruction.md", f'''# {t["title"]}

## Repository and baseline

- Repository: {REPO_URL}
- Baseline tag: {TAG}
- Baseline commit: {COMMIT}
- Relevant source: `{t["module"]}`

The repository is checked out at the pinned baseline inside the container at `/repo`. Dependencies are already installed. Implement the feature in the repository's own TypeScript source and public API.

## Objective

{t["objective"]}

## Required behavior and API

{t["behavior"]}

{t["api"]}

## Acceptance criteria

{criteria}

## Edge cases

{edges}

## Constraints

- Preserve existing behavior and existing public APIs.
- Use the repository's existing architecture and TypeScript conventions.
- Do not edit tests or add dependencies.
- Do not use network access at runtime.
- The solution must build and the existing Vitest suite must continue to pass.
''')

    shutil.copy(PATCHES / t["patch"], d / "solution" / "feature.patch")
    write(d / "solution" / "solve.sh", '''#!/bin/bash
set -euo pipefail
cd /repo
git apply --verbose /solution/feature.patch
''')
    chmodx(d / "solution" / "solve.sh")

    shutil.copy(TESTS / t["test"], d / "tests" / "feature.test.ts")
    write(d / "tests" / "vitest.f2p.config.ts", '''import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    conditions: ["@zod/source", "default"],
    externalConditions: ["@zod/source", "default"],
  },
  ssr: {
    resolve: {
      conditions: ["@zod/source", "default"],
      externalConditions: ["@zod/source", "default"],
    },
  },
  test: {
    root: "/repo",
    include: [".harbor-tests/feature.test.ts"],
    watch: false,
    isolate: true,
    typecheck: { enabled: false },
    setupFiles: [],
  },
});
''')
    write(d / "tests" / "vitest.p2p.config.ts", f'''import {{ defineConfig }} from "vitest/config";

export default defineConfig({{
  resolve: {{
    conditions: ["@zod/source", "default"],
    externalConditions: ["@zod/source", "default"],
  }},
  ssr: {{
    resolve: {{
      conditions: ["@zod/source", "default"],
      externalConditions: ["@zod/source", "default"],
    }},
  }},
  test: {{
    root: "/repo",
    include: ["packages/zod/src/v4/classic/tests/{t["p2p"]}.test.ts"],
    watch: false,
    isolate: true,
    typecheck: {{ enabled: false }},
    setupFiles: [],
  }},
}});
''')
    write(d / "tests" / "check_reward.mjs", '''import fs from "node:fs";

function collect(path) {
  const raw = JSON.parse(fs.readFileSync(path, "utf8"));
  const results = new Map();
  for (const file of raw.testResults ?? []) {
    for (const assertion of file.assertionResults ?? []) {
      results.set(assertion.fullName ?? assertion.title, assertion.status);
    }
  }
  return results;
}

const [f2pPath, p2pPath, f2pExpectedPath, p2pExpectedPath] = process.argv.slice(2);
const f2p = collect(f2pPath);
const p2p = collect(p2pPath);
const f2pExpected = JSON.parse(fs.readFileSync(f2pExpectedPath, "utf8"));
const p2pExpected = JSON.parse(fs.readFileSync(p2pExpectedPath, "utf8"));

const failures = [];
for (const name of f2pExpected) if (f2p.get(name) !== "passed") failures.push(`F2P ${name}: ${f2p.get(name) ?? "missing"}`);
for (const name of p2pExpected) if (p2p.get(name) !== "passed") failures.push(`P2P ${name}: ${p2p.get(name) ?? "missing"}`);
if (f2pExpected.length === 0) failures.push("F2P manifest is empty");
if (p2pExpected.length === 0) failures.push("P2P manifest is empty");
for (const failure of failures) console.error(failure);
console.log(failures.length === 0 ? "1.0" : "0.0");
''')
    write(d / "tests" / "fail_to_pass.json", json.dumps(["PENDING"], indent=2))
    write(d / "tests" / "pass_to_pass.json", json.dumps(["PENDING"], indent=2))
    write(d / "tests" / "test.sh", '''#!/bin/bash
set -u
mkdir -p /logs/verifier
cd /repo
rm -rf .harbor-tests
mkdir -p .harbor-tests
cp /tests/feature.test.ts /tests/vitest.f2p.config.ts /tests/vitest.p2p.config.ts /tests/check_reward.mjs /tests/fail_to_pass.json /tests/pass_to_pass.json .harbor-tests/
node_modules/.bin/vitest run --config .harbor-tests/vitest.f2p.config.ts --reporter=json --outputFile=/tmp/f2p.json >/logs/verifier/f2p.log 2>&1
F2P_EXIT=$?
node_modules/.bin/vitest run --config .harbor-tests/vitest.p2p.config.ts --reporter=json --outputFile=/tmp/p2p.json >/logs/verifier/p2p.log 2>&1
P2P_EXIT=$?
node .harbor-tests/check_reward.mjs /tmp/f2p.json /tmp/p2p.json /tests/fail_to_pass.json /tests/pass_to_pass.json >/logs/verifier/reward.txt 2>/logs/verifier/integrity.log
CHECK_EXIT=$?
echo "f2p_exit=$F2P_EXIT p2p_exit=$P2P_EXIT check_exit=$CHECK_EXIT" >>/logs/verifier/integrity.log
if [ "$CHECK_EXIT" -ne 0 ]; then echo "0.0" >/logs/verifier/reward.txt; fi
cat /logs/verifier/reward.txt
''')
    chmodx(d / "tests" / "test.sh")

    write(d / "environment" / "Dockerfile", f'''FROM node:22-bookworm

ENV DEBIAN_FRONTEND=noninteractive
RUN apt-get update && apt-get install -y --no-install-recommends git ca-certificates && rm -rf /var/lib/apt/lists/*
RUN npm install -g pnpm@10.12.1 --no-audit --no-fund

WORKDIR /repo
COPY baseline-zod-v4.6.7.tar.gz /tmp/zod.tar.gz
RUN tar -xzf /tmp/zod.tar.gz -C /repo --strip-components=1 && rm /tmp/zod.tar.gz \\
    && printf "packages:\\n  - 'packages/*'\\n" > pnpm-workspace.yaml \\
    && pnpm install --no-frozen-lockfile --config.package-manager-strict=false \\
    && git init -q && git add -A \\
    && git -c user.email=harbor@example.invalid -c user.name=Harbor commit -qm "zod {TAG} {COMMIT}"

WORKDIR /repo
''')
    shutil.copy(tarball, d / "environment" / "baseline-zod-v4.6.7.tar.gz")

print("generated", len(tasks), "tasks")
