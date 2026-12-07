# PNC Innodata AI Hackathon — Track 1 Coding Task Factory

Five new-feature Harbor tasks generated and validated from a pinned Zod baseline, plus the
reproducible Python factory that produced them.

## Results at a glance

| Check | Result |
|---|---|
| Five distinct new-feature tasks | PASS (5 tasks, 5 families) |
| Harbor 0.25 schema and lint | PASS (`evidence/harbor-lint.json`) |
| NOP reward 0.0 / Oracle reward 1.0 | PASS via the local Harbor contract (`evidence/harbor-local/summary.json`) |
| Real Docker/Harbor NOP + Oracle | Executed by `.github/workflows/harbor.yml` on push to `main`; results are committed to `evidence/harbor-ci/` |
| Mutation detection | PASS (5/5 semantically broken implementations rejected) |
| Repeatability | PASS (byte-identical regeneration) |
| Distinctness | PASS (max patch overlap 0.4667, max test overlap 0.3684) |

Real Harbor execution needs Docker. The development host has no usable container runtime, so the
committed local evidence executes the shipped `tests/test.sh` against a fresh baseline using Harbor's
`/repo`, `/tests`, `/logs` and `/solution` contract. GitHub Actions performs the real NOP/Oracle runs
on a Docker-capable runner and records the results.

## Baseline

- Repository: https://github.com/colinhacks/zod
- Tag: `v4.6.7`
- Commit: `b500a2ee95134f81d74da7911d7378dd2853d042`
- License: MIT (`LICENSES/ZOD_LICENSE`)
- Baseline archive SHA-256: `458f0334064e952270939b5fb6248214e5bc099af634f8c43134aa3a2cd0ab83`

## Tasks

| Task | New API | Family | F2P | P2P |
|---|---|---|---|---|
| `ZOD-467-001-number-clamp` | `z.number().clamp(min, max)` | number | 4 | 33 |
| `ZOD-467-002-string-truncate` | `z.string().truncate(maxLength, suffix?)` | string | 5 | 56 |
| `ZOD-467-003-array-unique` | `z.array(...).unique({ key? })` | array | 5 | 10 |
| `ZOD-467-004-date-add-days` | `z.date().addDays(days)` | date | 5 | 5 |
| `ZOD-467-005-map-invert` | `z.map(...).invert()` | map | 4 | 13 |

Each task package contains `task.toml`, `instruction.md`, `solution/solve.sh` plus
`solution/feature.patch`, the verifier (`tests/test.sh`, `tests/feature.test.ts`, reward logic,
F2P/P2P manifests, pristine regression tests), and `environment/Dockerfile` with the pinned source
tarball.

## Repository layout

```
HACKATHON_FINAL/
├── pipeline/                  official Python Coding Task Factory
│   ├── factory.py             CLI: doctor, generate, validate, lint, report, all
│   ├── taskfactory/           catalog, generation, local validation, reports
│   └── tests/                 unit and shipped-task tests
├── tasks/                     five generated Harbor task packages
├── evidence/                  local Harbor-contract, lint, structure, distinctness, repeatability
├── .github/workflows/         CI + real Harbor NOP/Oracle matrix
├── upstream/zod/              pinned upstream clone
├── baseline-zod-v4.6.7.tar.gz
├── factory/                   preserved legacy prototype (see factory/LEGACY.md)
├── docs/                      baseline manifest, schema notes, environment blocker
└── *.md                       reports, compliance matrix, licensing, demo
```

## Run the factory

The pipeline is stdlib-only Python (3.11+). Probes and local validation use Node, pnpm and the
dependencies already installed in `upstream/zod/node_modules`.

```bash
python3 pipeline/factory.py doctor --repo .
python3 pipeline/factory.py generate --repo . --out tasks --count 5 \
  --seed pnc-innodata-2026 \
  --templates number-clamp,string-truncate,array-unique,date-add-days,map-invert
python3 pipeline/factory.py validate --repo . --tasks tasks --out evidence/harbor-local
python3 pipeline/factory.py lint --tasks tasks --out evidence/harbor-lint.json
python3 pipeline/factory.py report --repo . --tasks tasks --evidence evidence --count 5 \
  --seed pnc-innodata-2026 \
  --templates number-clamp,string-truncate,array-unique,date-add-days,map-invert
```

`python3 pipeline/factory.py all ...` runs the full sequence. `doctor` reports probe and Harbor
readiness; add `--strict` if missing probe dependencies should be an error. `python3 -m unittest
discover -s pipeline/tests -t pipeline -v` runs the unit and package tests.

## Real Harbor run

On a Docker-capable host with Harbor 0.25:

```bash
TASK=tasks/ZOD-467-001-number-clamp
harbor run -p "$TASK" -a nop -k 1 -o out/nop --no-delete -y
harbor run -p "$TASK" -a oracle -k 1 -o out/oracle --no-delete -y
```

Expected: NOP reward `0.0`, Oracle reward `1.0`. The GitHub Actions workflow does this for every
task, asserts both rewards, uploads the logs as artifacts, and commits a summary plus verifier logs
to `evidence/harbor-ci/`.

## Documentation

- `TECHNICAL_REPORT.md` — design, validation and results
- `COMPLIANCE_MATRIX.md` — requirement-by-requirement status
- `TASK_INDEX.md` — task inventory
- `DISTINCTNESS_REPORT.md` — pairwise variation
- `REPEATABILITY_REPORT.md` — deterministic regeneration
- `FINAL_VALIDATION_REPORT.md` — consolidated validation
- `EVIDENCE_INDEX.md` — evidence map
- `DEMO.md` — walkthrough
- `SECURITY_REPORT.md` — secrets, isolation and supply chain
- `pipeline/README.md` — factory internals
- `docs/HARBOR_025_SCHEMA_NOTES.md` — Harbor 0.25 contract notes
- `docs/ENVIRONMENT_BLOCKER.md` — local Docker limitation

## Licensing

Zod stays MIT-licensed and is not relicensed. Generated task materials and the Python factory are
original work. See `LICENSING.md` and `THIRD_PARTY_NOTICES.md`.
