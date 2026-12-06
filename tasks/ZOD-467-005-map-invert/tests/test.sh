#!/bin/bash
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
