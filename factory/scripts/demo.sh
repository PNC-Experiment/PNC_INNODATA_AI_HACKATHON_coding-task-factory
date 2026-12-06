#!/usr/bin/env bash
# End-to-end demonstration of the Coding Task Factory.
#
# Usage:
#   ./scripts/demo.sh <target-repo> <disposable-db-url> [challenge-count]
#
# Example:
#   ./scripts/demo.sh ../Sample_RUN_1/baseline_worktree \
#     postgres://postgres@127.0.0.1:55432/ctf_verify_1 4
#
# No container runtime is assumed, so validation runs with --unsafe-local.
# That flag is required for the documented local-restricted backend and does
# not make the execution sandboxed.
set -euo pipefail

REPO="${1:?target repository path is required}"
DB_URL="${2:?disposable PostgreSQL URL is required}"
COUNT="${3:-4}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

echo "== 1. Inspect repository"
node bin/ctf.js inspect --repo "$REPO"

echo
echo "== 2. Generate $COUNT challenges"
node bin/ctf.js generate --repo "$REPO" --count "$COUNT"

echo
echo "== 3. Validate each challenge (baseline -> reference -> mutation)"
for dir in generated_challenges/*/; do
  id="$(basename "$dir")"
  echo "-- $id"
  node bin/ctf.js validate --challenge "$dir" --repo "$REPO" --db-url "$DB_URL" --unsafe-local \
    | grep -E '"verdict"|"reasons"|"status"' || true
done

echo
echo "== 4. Compare challenge distinctness"
node bin/ctf.js compare --batch generated_challenges

echo
echo "== 5. Repeat validation for one challenge"
first="$(ls -d generated_challenges/*/ | head -1)"
node bin/ctf.js repeat --challenge "$first" --repo "$REPO" --db-url "$DB_URL" --runs 2 --unsafe-local \
  | grep -E '"taskId"|"consistent"|"notes"' || true

echo
echo "== 6. Factory gates"
node bin/ctf.js gates | head -40

echo
echo "Demo complete. Reports are under coding-task-factory/reports and each bundle's validation/."
