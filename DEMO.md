# Demo and Walkthrough

## 1. Baseline identity

```bash
git -C upstream/zod log -1 --format='%H %d %ci'
cat docs/BASELINE_MANIFEST.json
sha256sum baseline-zod-v4.6.7.tar.gz
```

Expected commit `b500a2ee95134f81d74da7911d7378dd2853d042`, archive hash
`458f0334064e952270939b5fb6248214e5bc099af634f8c43134aa3a2cd0ab83`.

## 2. Absence and task inventory

```bash
cat evidence/feature-absence-check.txt
cat TASK_INDEX.md
find tasks/ZOD-467-001-number-clamp -type f | sort
```

## 3. Factory checks

```bash
python3 pipeline/factory.py doctor --repo .
python3 -m unittest discover -s pipeline/tests -t pipeline -v
```

The doctor output separates probe readiness (Node/pnpm/deps) from Harbor readiness (Docker daemon +
Harbor binary).

## 4. Repeatable generation

```bash
python3 pipeline/factory.py generate --repo . --out /tmp/opencode/demo-tasks --count 5 \
  --seed pnc-innodata-2026 \
  --templates number-clamp,string-truncate,array-unique,date-add-days,map-invert
diff -r --exclude=provenance tasks /tmp/opencode/demo-tasks
```

The shipped tasks differ from a fresh generation only in probe-derived fields.

## 5. Local Harbor-contract validation

```bash
python3 pipeline/factory.py validate --repo . --tasks tasks --out /tmp/opencode/demo-evidence
python3 - <<'PY'
import json
summary = json.load(open("/tmp/opencode/demo-evidence/summary.json"))
for task in summary["tasks"]:
    print(task["task_id"], "nop=", task["nop"]["reward"], "oracle=", task["oracle"]["reward"],
          "mutation=", task["mutation"]["reward"], "status=", task["status"])
PY
```

Shipped evidence: `evidence/harbor-local/summary.json`.

## 6. Lint and reports

```bash
python3 pipeline/factory.py lint --tasks tasks --out evidence/harbor-lint.json
python3 pipeline/factory.py report --repo . --tasks tasks --evidence evidence --count 5 \
  --seed pnc-innodata-2026 \
  --templates number-clamp,string-truncate,array-unique,date-add-days,map-invert
cat COMPLIANCE_MATRIX.md
```

## 7. Real Harbor

On a Docker-capable host with Harbor 0.25:

```bash
TASK=tasks/ZOD-467-001-number-clamp
harbor run -p "$TASK" -a nop -k 1 -o out/nop --no-delete -y
harbor run -p "$TASK" -a oracle -k 1 -o out/oracle --no-delete -y
```

Expected rewards: NOP `0.0`, Oracle `1.0`. Locally this is blocked by a container-runtime
capability limitation; GitHub Actions runs the same commands for all five tasks. See the latest
`harbor` workflow run and `evidence/harbor-ci/summary.json`.

## 8. Honest disclosure

The development host cannot start Docker containers (`Error creating mount namespace before pivot:
operation not permitted`). Local validation is a faithful execution of the shipped `test.sh` against
Harbor's path contract, not a claimed Docker run. Real Harbor evidence is produced by CI.
