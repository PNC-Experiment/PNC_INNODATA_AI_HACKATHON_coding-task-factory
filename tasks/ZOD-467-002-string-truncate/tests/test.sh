#!/bin/bash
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
