# HACKATHON_FINAL — Innodata AI Hackathon 2026 Track 1

Official, non-destructive output package. The original workspace and SmartNFC material are preserved outside this directory.

## Selected repository

- https://github.com/colinhacks/zod
- Tag `v4.6.7`
- Commit `b500a2ee95134f81d74da7911d7378dd2853d042`

## Layout

```
HACKATHON_FINAL/
├── tasks/                 5 Harbor task packages (task.toml, instruction, solution, tests, environment)
├── upstream/zod/          pinned upstream clone
├── baseline-zod-v4.6.7.tar.gz
├── factory/               preserved Coding Task Factory + Harbor export tools
├── evidence/              baseline, local NOP/Oracle analogue, mutation, distinctness, environment
├── docs/                  baseline manifest, Harbor 0.25 schema notes, blocker
├── TASK_INDEX.md
├── COMPLIANCE_MATRIX.md
├── TECHNICAL_REPORT.md
├── DISTINCTNESS_REPORT.md
├── REPEATABILITY_REPORT.md
├── SECURITY_REPORT.md
├── LICENSING.md
├── THIRD_PARTY_NOTICES.md
├── DEMO.md
└── LICENSES/ZOD_LICENSE
```

## Status

Local behavioral validation passed for all five tasks. **Harbor NOP/Oracle validation is NOT complete** because Docker is unavailable in this environment. See `COMPLIANCE_MATRIX.md` and `docs/ENVIRONMENT_BLOCKER.md`.

## Run Harbor on a Docker-capable host

```
cd HACKATHON_FINAL
TASK=tasks/ZOD-467-001-number-clamp
harbor run -p "$TASK" -a nop -k 1 -o out/nop --no-delete -y
harbor run -p "$TASK" -a oracle -k 1 -o out/oracle --no-delete -y
```

Expected: NOP reward `0.0`, Oracle reward `1.0`.
