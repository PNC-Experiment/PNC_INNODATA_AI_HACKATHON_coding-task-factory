"""Generate Harbor task packages from the pinned zod baseline."""

from __future__ import annotations

import datetime as dt
import difflib
import json
import os
import shutil
import textwrap
from pathlib import Path
from typing import Any, Iterable

from . import catalog
from .repo import RepoInfo, load_repo, read_baseline_member
from .util import (
    FactoryError,
    ensure_dir,
    extract_tarball,
    hash_tree,
    link_tree,
    read_json,
    run,
    safe_rmtree,
    sha256_file,
    sha256_text,
    temp_dir,
    toml_string,
    write_json,
    write_text,
)

PIPELINE_VERSION = "1.1.0"
AUTHOR = '{ name = "PNC G-Colab", email = "pncgcolab@gmail.com" }'


CHECK_REWARD_JS = """import fs from "node:fs";

function readJson(path) {
  try {
    return JSON.parse(fs.readFileSync(path, "utf8"));
  } catch {
    return null;
  }
}

function collect(raw) {
  const results = new Map();
  for (const file of raw?.testResults ?? []) {
    for (const assertion of file.assertionResults ?? []) {
      const name = assertion.fullName ?? assertion.title;
      if (name) results.set(name, assertion.status);
    }
  }
  return results;
}

const [f2pPath, p2pPath, f2pExpectedPath, p2pExpectedPath, metricsPath] =
  process.argv.slice(2);
const f2p = collect(readJson(f2pPath));
const p2p = collect(readJson(p2pPath));
const f2pExpected = readJson(f2pExpectedPath) ?? [];
const p2pExpected = readJson(p2pExpectedPath) ?? [];

const f2pResults = f2pExpected.map((name) => ({
  name,
  status: f2p.get(name) ?? "missing",
}));
const p2pResults = p2pExpected.map((name) => ({
  name,
  status: p2p.get(name) ?? "missing",
}));
const f2pPassed = f2pResults.filter((item) => item.status === "passed").length;
const p2pPassed = p2pResults.filter((item) => item.status === "passed").length;
const f2pFailures = f2pResults.filter((item) => item.status !== "passed");
const p2pFailures = p2pResults.filter((item) => item.status !== "passed");

let reward = 0;
if (p2pExpected.length > 0 && f2pExpected.length > 0 && p2pFailures.length === 0) {
  reward = f2pPassed / f2pExpected.length;
  if (reward > 0.999999) reward = 1;
}

const metrics = {
  reward,
  f2p_passed: f2pPassed,
  f2p_total: f2pExpected.length,
  p2p_passed: p2pPassed,
  p2p_total: p2pExpected.length,
  f2p: f2pResults,
  p2p: p2pResults,
};
if (metricsPath) fs.writeFileSync(metricsPath, JSON.stringify(metrics, null, 2) + "\\n");

for (const failure of [...p2pFailures, ...f2pFailures]) {
  console.error(`${failure.name}: ${failure.status}`);
}
console.log(reward.toFixed(4));
"""


SOLVE_SH = """#!/bin/bash
set -euo pipefail
REPO_ROOT="${HARBOR_REPO_ROOT:-/repo}"
SOLUTION_ROOT="${HARBOR_SOLUTION_ROOT:-/solution}"
cd "$REPO_ROOT"
git apply --verbose "$SOLUTION_ROOT/feature.patch"
"""


TEST_SH = r"""#!/bin/bash
set -u
REPO_ROOT="${HARBOR_REPO_ROOT:-/repo}"
TESTS_ROOT="${HARBOR_TESTS_ROOT:-/tests}"
LOGS_ROOT="${HARBOR_LOGS_ROOT:-/logs}"
VERIFIER_DIR="$LOGS_ROOT/verifier"
mkdir -p "$VERIFIER_DIR"

if [ ! -d "$REPO_ROOT" ]; then
  echo "0.0" >"$VERIFIER_DIR/reward.txt"
  echo "missing repo root: $REPO_ROOT" >"$VERIFIER_DIR/integrity.log"
  cat "$VERIFIER_DIR/reward.txt"
  exit 0
fi
cd "$REPO_ROOT" || {
  echo "0.0" >"$VERIFIER_DIR/reward.txt"
  exit 0
}

rm -rf .harbor-tests
mkdir -p .harbor-tests
cp "$TESTS_ROOT"/feature.test.ts \
   "$TESTS_ROOT"/vitest.f2p.config.ts \
   "$TESTS_ROOT"/vitest.p2p.config.ts \
   "$TESTS_ROOT"/check_reward.mjs \
   "$TESTS_ROOT"/fail_to_pass.json \
   "$TESTS_ROOT"/pass_to_pass.json \
   .harbor-tests/ 2>>"$VERIFIER_DIR/integrity.log"

# Restore pristine regression tests from the verifier-owned copy. This
# prevents an agent from weakening the P2P suite by editing repository tests.
if [ -d "$TESTS_ROOT/regression" ]; then
  while IFS= read -r -d '' file; do
    rel="${file#"$TESTS_ROOT/regression/"}"
    mkdir -p "$(dirname "$REPO_ROOT/$rel")"
    cp "$file" "$REPO_ROOT/$rel"
  done < <(find "$TESTS_ROOT/regression" -type f -print0)
fi

F2P_JSON="$VERIFIER_DIR/f2p.json"
P2P_JSON="$VERIFIER_DIR/p2p.json"
rm -f "$F2P_JSON" "$P2P_JSON"

node_modules/.bin/vitest run \
  --config .harbor-tests/vitest.f2p.config.ts \
  --reporter=json \
  --outputFile="$F2P_JSON" \
  >"$VERIFIER_DIR/f2p.log" 2>&1
F2P_EXIT=$?

node_modules/.bin/vitest run \
  --config .harbor-tests/vitest.p2p.config.ts \
  --reporter=json \
  --outputFile="$P2P_JSON" \
  >"$VERIFIER_DIR/p2p.log" 2>&1
P2P_EXIT=$?

node .harbor-tests/check_reward.mjs \
  "$F2P_JSON" \
  "$P2P_JSON" \
  "$TESTS_ROOT/fail_to_pass.json" \
  "$TESTS_ROOT/pass_to_pass.json" \
  "$VERIFIER_DIR/metrics.json" \
  >"$VERIFIER_DIR/reward.txt" \
  2>"$VERIFIER_DIR/failures.log"
CHECK_EXIT=$?

echo "f2p_exit=$F2P_EXIT p2p_exit=$P2P_EXIT check_exit=$CHECK_EXIT" >"$VERIFIER_DIR/integrity.log"
if [ "$CHECK_EXIT" -ne 0 ]; then
  echo "0.0" >"$VERIFIER_DIR/reward.txt"
fi
cat "$VERIFIER_DIR/reward.txt"
"""


VITEST_CONFIG = """import {{ defineConfig }} from "vitest/config";

const repoRoot = process.env.HARBOR_REPO_ROOT ?? "/repo";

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
    root: repoRoot,
    include: [{include}],
    watch: false,
    isolate: true,
    typecheck: {{ enabled: false }},
    setupFiles: [],
  }},
}});
"""


DOCKERFILE = """FROM node:22-bookworm

ENV DEBIAN_FRONTEND=noninteractive
RUN apt-get update && apt-get install -y --no-install-recommends git ca-certificates && rm -rf /var/lib/apt/lists/*
RUN npm install -g pnpm@10.12.1 --no-audit --no-fund

WORKDIR /repo
COPY {tarball_name} /tmp/zod.tar.gz
RUN tar -xzf /tmp/zod.tar.gz -C /repo --strip-components=1 && rm /tmp/zod.tar.gz \\
    && printf "packages:\\n  - 'packages/*'\\n" > pnpm-workspace.yaml \\
    && pnpm install --ignore-scripts --no-frozen-lockfile --config.package-manager-strict=false \\
    && git init -q && git add -A \\
    && git -c user.email=harbor@example.invalid -c user.name=Harbor commit -qm "zod {tag} {commit}"

WORKDIR /repo
"""


INSTRUCTION = """# {title}

## Repository and baseline

- Repository: {repo_url}
- Baseline tag: {tag}
- Baseline commit: {commit}
- Relevant source: `{source_module}`

The repository is checked out at the pinned baseline inside the container at `/repo`. Dependencies are already installed. Implement the feature in the repository's own TypeScript source and public API.

## Objective

{objective}

## Required behavior and API

{required_api}

## Acceptance criteria

{acceptance}

## Edge cases

{edge_cases}

## Constraints

- Preserve existing behavior and existing public APIs.
- Use the repository's existing architecture and TypeScript conventions.
- Do not edit tests or add dependencies.
- Do not use network access at runtime.
- The solution must build and the existing Vitest suite must continue to pass.

## Validation

The verifier runs a hidden feature suite for this API and an existing regression suite from the repository. Both must pass. Existing validation must run against the raw input before any transform introduced by this feature.
"""


def apply_edits(source: str, template: catalog.Template) -> str:
    for marker in template.absence_markers:
        if marker in source:
            raise FactoryError(
                f"Template {template.key} is not a new feature: marker {marker!r} already exists in the baseline"
            )
    patched = source
    for index, edit in enumerate(template.edits, start=1):
        occurrences = patched.count(edit.old)
        if occurrences != 1:
            raise FactoryError(
                f"Template {template.key} edit #{index} matched {occurrences} times "
                "(expected exactly 1). The pinned source changed?"
            )
        patched = patched.replace(edit.old, edit.new, 1)
    return patched


def make_patch(path: str, old: str, new: str) -> str:
    diff = difflib.unified_diff(
        old.splitlines(keepends=True),
        new.splitlines(keepends=True),
        fromfile=f"a/{path}",
        tofile=f"b/{path}",
        n=3,
    )
    body = "".join(diff)
    if not body:
        raise FactoryError("Generated patch is empty")
    return f"diff --git a/{path} b/{path}\n{body}"


def build_instruction(repo: RepoInfo, template: catalog.Template) -> str:
    acceptance = "\n".join(f"- {item}" for item in template.acceptance)
    edge_cases = "\n".join(f"- {item}" for item in template.edge_cases)
    return INSTRUCTION.format(
        title=template.title,
        repo_url=repo.repository_url,
        tag=repo.tag,
        commit=repo.base_commit,
        source_module=repo.source_module,
        objective=template.objective,
        required_api=template.required_api,
        acceptance=acceptance,
        edge_cases=edge_cases,
    )


def build_task_toml(
    repo: RepoInfo,
    template: catalog.Template,
    *,
    seed: str | None,
    f2p_count: int,
    p2p_count: int,
    probe: bool,
) -> str:
    keywords = ["zod", "typescript", "feature-development", "harbor", *template.tags]
    keyword_text = ", ".join(toml_string(item) for item in dict.fromkeys(keywords))
    seed_value = seed if seed is not None else ""
    probe_status = "completed" if probe else "skipped"
    return f"""schema_version = "1.4"

[task]
name = "innodata/{template.slug}"
version = "1.0.0"
description = {toml_string(template.description)}
authors = [{AUTHOR}]
keywords = [{keyword_text}]

[metadata]
repo_url = {toml_string(repo.repository_url)}
repo_tag = {toml_string(repo.tag)}
base_commit = {toml_string(repo.base_commit)}
repo_version = {toml_string(repo.version)}
license = {toml_string(repo.license)}
task_kind = "feature-development"
source_module = {toml_string(repo.source_module)}
feature_api = {toml_string(template.feature_api)}
feature_family = {toml_string(template.family)}
difficulty = {toml_string(template.difficulty)}
pipeline = "pipeline/taskfactory"
pipeline_version = {toml_string(PIPELINE_VERSION)}
variant_seed = {toml_string(seed_value)}
probe = {toml_string(probe_status)}
f2p_count = {f2p_count}
p2p_count = {p2p_count}
baseline_archive_sha256 = {toml_string(repo.tarball_sha256)}
baseline_source_sha256 = {toml_string(repo.baseline_source_sha256)}

[metadata.harbor.lint]
ignore = ["shared-verifier"]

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
"""


def write_task(
    out_dir: Path,
    repo: RepoInfo,
    template: catalog.Template,
    *,
    patch: str,
    patched_source: str,
    f2p: list[str],
    p2p: list[str],
    p2p_source: str,
    seed: str | None,
    probe: bool,
) -> Path:
    task_dir = out_dir / template.task_id
    safe_rmtree(task_dir)
    ensure_dir(task_dir)

    write_text(task_dir / "instruction.md", build_instruction(repo, template))
    write_text(
        task_dir / "task.toml",
        build_task_toml(
            repo,
            template,
            seed=seed,
            f2p_count=len(f2p),
            p2p_count=len(p2p),
            probe=probe,
        ),
    )

    write_text(task_dir / "solution" / "feature.patch", patch)
    write_text(task_dir / "solution" / "solve.sh", SOLVE_SH, executable=True)

    tests_dir = task_dir / "tests"
    write_text(tests_dir / "feature.test.ts", template.feature_test)
    write_json(tests_dir / "fail_to_pass.json", f2p)
    write_json(tests_dir / "pass_to_pass.json", p2p)
    write_text(tests_dir / "check_reward.mjs", CHECK_REWARD_JS)
    write_text(
        tests_dir / "vitest.f2p.config.ts",
        VITEST_CONFIG.format(include='".harbor-tests/feature.test.ts"'),
    )
    write_text(
        tests_dir / "vitest.p2p.config.ts",
        VITEST_CONFIG.format(include=json.dumps(template.p2p_test)),
    )
    write_text(tests_dir / "test.sh", TEST_SH, executable=True)
    write_text(tests_dir / "regression" / template.p2p_test, p2p_source)

    environment_dir = task_dir / "environment"
    ensure_dir(environment_dir)
    shutil.copy2(repo.tarball, environment_dir / repo.tarball.name)
    write_text(
        environment_dir / "Dockerfile",
        DOCKERFILE.format(
            tarball_name=repo.tarball.name,
            tag=repo.tag,
            commit=repo.base_commit,
        ),
    )

    provenance = {
        "task_id": template.task_id,
        "template": template.key,
        "title": template.title,
        "family": template.family,
        "difficulty": template.difficulty,
        "feature_api": template.feature_api,
        "source_module": repo.source_module,
        "base_commit": repo.base_commit,
        "repo_tag": repo.tag,
        "repo_url": repo.repository_url,
        "baseline_archive_sha256": repo.tarball_sha256,
        "baseline_source_sha256": repo.baseline_source_sha256,
        "patched_source_sha256": sha256_text(patched_source),
        "patch_sha256": sha256_text(patch),
        "feature_test_sha256": sha256_text(template.feature_test),
        "p2p_test": template.p2p_test,
        "p2p_test_sha256": sha256_text(p2p_source),
        "mutation": {
            "find": template.mutation_find,
            "replace": template.mutation_replace,
        },
        "seed": seed,
        "pipeline_version": PIPELINE_VERSION,
        "f2p": f2p,
        "p2p": p2p,
    }
    write_json(task_dir / "provenance" / "task.json", provenance)
    return task_dir


def _collect_results(path: Path) -> dict[str, str]:
    raw = read_json(path)
    results: dict[str, str] = {}
    for file in raw.get("testResults", []):
        for assertion in file.get("assertionResults", []):
            name = assertion.get("fullName") or assertion.get("title")
            if name:
                results[str(name)] = str(assertion.get("status"))
    return results


def _run_vitest(workspace: Path, config: Path, output: Path) -> tuple[int, str]:
    executable = workspace / "node_modules" / ".bin" / "vitest"
    if not executable.exists():
        raise FactoryError(f"vitest is not installed at {executable}")
    result = run(
        [
            str(executable),
            "run",
            "--config",
            str(config),
            "--reporter=json",
            f"--outputFile={output}",
        ],
        cwd=workspace,
        env={"HARBOR_REPO_ROOT": str(workspace)},
        check=False,
        timeout=600,
    )
    log = (result.stdout or "") + (result.stderr or "")
    return result.returncode, log


def prepare_workspace(repo: RepoInfo, workspace: Path) -> Path:
    ensure_dir(workspace)
    extract_tarball(repo.tarball, workspace)
    if repo.node_modules is None:
        raise FactoryError(
            "Dependencies are not installed: no node_modules with .bin/vitest found. "
            "Run with --no-probe or point --deps at an installed zod node_modules."
        )
    link_tree(repo.node_modules, workspace / "node_modules")
    run(["git", "init", "-q"], cwd=workspace)
    run(["git", "add", "-A"], cwd=workspace)
    run(
        [
            "git",
            "-c",
            "user.email=harbor@example.invalid",
            "-c",
            "user.name=Harbor",
            "commit",
            "-qm",
            "baseline",
        ],
        cwd=workspace,
    )
    return workspace


def probe_task(
    repo: RepoInfo,
    workspace: Path,
    template: catalog.Template,
    patch: str,
    *,
    work: Path,
) -> tuple[list[str], list[str]]:
    tests_dir = workspace / ".harbor-tests"
    safe_rmtree(tests_dir)
    ensure_dir(tests_dir)
    write_text(tests_dir / "feature.test.ts", template.feature_test)
    write_text(
        tests_dir / "vitest.f2p.config.ts",
        VITEST_CONFIG.format(include='".harbor-tests/feature.test.ts"'),
    )
    write_text(
        tests_dir / "vitest.p2p.config.ts",
        VITEST_CONFIG.format(include=json.dumps(template.p2p_test)),
    )

    # Every feature test must fail on the unpatched baseline. Otherwise NOP
    # would earn a non-zero reward (for example, an invalid-argument test that
    # passes because the missing method throws the expected error type).
    f2p_baseline_json = work / f"{template.key}-f2p-baseline.json"
    exit_code, log = _run_vitest(workspace, tests_dir / "vitest.f2p.config.ts", f2p_baseline_json)
    if not f2p_baseline_json.exists():
        raise FactoryError(
            f"{template.task_id}: baseline feature probe produced no JSON (exit {exit_code}).\n{log[-4000:]}"
        )
    baseline_feature_results = _collect_results(f2p_baseline_json)
    baseline_feature_passed = [
        name for name, status in baseline_feature_results.items() if status == "passed"
    ]
    if baseline_feature_passed:
        raise FactoryError(
            f"{template.task_id}: feature tests pass without the feature; NOP would be non-zero: "
            f"{baseline_feature_passed}"
        )

    p2p_baseline_json = work / f"{template.key}-p2p-baseline.json"
    exit_code, log = _run_vitest(workspace, tests_dir / "vitest.p2p.config.ts", p2p_baseline_json)
    if not p2p_baseline_json.exists():
        raise FactoryError(
            f"{template.task_id}: baseline P2P probe produced no JSON (exit {exit_code}).\n{log[-4000:]}"
        )
    baseline_results = _collect_results(p2p_baseline_json)
    p2p_names = [name for name, status in baseline_results.items() if status == "passed"]
    if not p2p_names:
        raise FactoryError(f"{template.task_id}: baseline P2P probe found no passing tests")

    patch_path = tests_dir / "feature.patch"
    write_text(patch_path, patch)
    check = run(["git", "apply", "--check", str(patch_path)], cwd=workspace, check=False)
    if check.returncode != 0:
        raise FactoryError(
            f"{template.task_id}: generated patch does not apply.\n{(check.stderr or '').strip()}"
        )
    run(["git", "apply", str(patch_path)], cwd=workspace)

    f2p_json = work / f"{template.key}-f2p.json"
    exit_code, log = _run_vitest(workspace, tests_dir / "vitest.f2p.config.ts", f2p_json)
    if not f2p_json.exists():
        raise FactoryError(
            f"{template.task_id}: feature probe produced no JSON (exit {exit_code}).\n{log[-4000:]}"
        )
    feature_results = _collect_results(f2p_json)
    f2p_names = [name for name, status in feature_results.items() if status == "passed"]
    failures = {name: status for name, status in feature_results.items() if status != "passed"}
    if not f2p_names or failures:
        raise FactoryError(
            f"{template.task_id}: feature probe failed.\n"
            f"passed={f2p_names}\nfailures={failures}\n{log[-4000:]}"
        )

    p2p_patched_json = work / f"{template.key}-p2p-patched.json"
    exit_code, log = _run_vitest(workspace, tests_dir / "vitest.p2p.config.ts", p2p_patched_json)
    if not p2p_patched_json.exists():
        raise FactoryError(
            f"{template.task_id}: patched P2P probe produced no JSON (exit {exit_code}).\n{log[-4000:]}"
        )
    patched_results = _collect_results(p2p_patched_json)
    regressions = {name: patched_results.get(name, "missing") for name in p2p_names if patched_results.get(name) != "passed"}
    if regressions:
        raise FactoryError(
            f"{template.task_id}: feature patch regresses existing tests: {regressions}"
        )

    run(["git", "reset", "--hard", "HEAD"], cwd=workspace)
    run(["git", "clean", "-fd", "-e", "node_modules"], cwd=workspace)
    return f2p_names, p2p_names


def generate(
    *,
    repo_root: Path,
    out_dir: Path,
    count: int = 5,
    seed: str | None = None,
    template_keys: Iterable[str] | None = None,
    probe: bool = True,
    clean: bool = True,
    deps: Path | None = None,
    base_commit: str | None = None,
    tarball: Path | None = None,
) -> dict[str, Any]:
    repo = load_repo(repo_root, deps=deps, base_commit=base_commit, tarball=tarball)
    templates = catalog.select_templates(count, seed, template_keys)

    patches: dict[str, str] = {}
    patched_sources: dict[str, str] = {}
    for template in templates:
        patched = apply_edits(repo.baseline_source, template)
        patches[template.key] = make_patch(repo.source_module, repo.baseline_source, patched)
        patched_sources[template.key] = patched

    p2p_sources = {
        template.key: read_baseline_member(repo, template.p2p_test).decode("utf-8")
        for template in templates
    }

    manifests: dict[str, tuple[list[str], list[str]]] = {}
    if probe:
        workspace = prepare_workspace(repo, temp_dir("zod-probe-"))
        probe_work = temp_dir("zod-probe-results-")
        try:
            for template in templates:
                manifests[template.key] = probe_task(
                    repo,
                    workspace,
                    template,
                    patches[template.key],
                    work=probe_work,
                )
        finally:
            safe_rmtree(workspace)
            safe_rmtree(probe_work)
    else:
        manifests = {template.key: ([], []) for template in templates}

    ensure_dir(out_dir)
    if clean:
        for child in out_dir.iterdir():
            if child.is_dir() and child.name.startswith("ZOD-467-"):
                safe_rmtree(child)

    written: list[dict[str, Any]] = []
    for template in templates:
        f2p, p2p = manifests[template.key]
        write_task(
            out_dir,
            repo,
            template,
            patch=patches[template.key],
            patched_source=patched_sources[template.key],
            f2p=f2p,
            p2p=p2p,
            p2p_source=p2p_sources[template.key],
            seed=seed,
            probe=probe,
        )
        written.append(
            {
                "task_id": template.task_id,
                "template": template.key,
                "family": template.family,
                "f2p_count": len(f2p),
                "p2p_count": len(p2p),
                "patch_sha256": sha256_text(patches[template.key]),
                "feature_test_sha256": sha256_text(template.feature_test),
            }
        )

    files = hash_tree(out_dir, exclude=["GENERATION_MANIFEST.json"])
    manifest = {
        "pipeline_version": PIPELINE_VERSION,
        "seed": seed,
        "probe": probe,
        "base_commit": repo.base_commit,
        "repo_tag": repo.tag,
        "repository_url": repo.repository_url,
        "baseline_archive_sha256": repo.tarball_sha256,
        "baseline_source_sha256": repo.baseline_source_sha256,
        "templates": written,
        "files_sha256": files,
    }
    write_json(out_dir / "GENERATION_MANIFEST.json", manifest)
    return manifest
