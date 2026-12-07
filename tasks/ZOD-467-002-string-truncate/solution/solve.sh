#!/bin/bash
set -euo pipefail
REPO_ROOT="${HARBOR_REPO_ROOT:-/repo}"
SOLUTION_ROOT="${HARBOR_SOLUTION_ROOT:-/solution}"
cd "$REPO_ROOT"
git apply --verbose "$SOLUTION_ROOT/feature.patch"
