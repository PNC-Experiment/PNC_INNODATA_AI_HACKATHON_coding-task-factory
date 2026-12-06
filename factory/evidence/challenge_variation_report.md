# Challenge variation report

Generated: 2026-12-06T16:56:48.054Z
Tasks compared: 4
Verdict: **DISTINCT** (flagged pairs: 0)

## Pairwise comparison

| A | B | File Jaccard | Requirement similarity | Test similarity | Patch similarity | Flagged |
|---|---|---:|---:|---:|---:|:---:|
| CTF-2026-001 | CTF-2026-002 | 0 | 0.17 | 0.108 | 0.112 | ok |
| CTF-2026-001 | CTF-2026-003 | 0.5 | 0.165 | 0.128 | 0.112 | ok |
| CTF-2026-001 | CTF-2026-004 | 1 | 0.216 | 0.191 | 0.214 | ok |
| CTF-2026-002 | CTF-2026-003 | 0 | 0.15 | 0.139 | 0.096 | ok |
| CTF-2026-002 | CTF-2026-004 | 0 | 0.178 | 0.139 | 0.129 | ok |
| CTF-2026-003 | CTF-2026-004 | 0.5 | 0.189 | 0.156 | 0.108 | ok |

## Method

- **File Jaccard:** overlap of affected modules plus files touched by the reference patch.
- **Requirement similarity:** token-set Jaccard over description, functional/non-functional statements and acceptance criteria.
- **Test similarity:** token-set Jaccard over the generated check names.
- **Patch similarity:** token-set Jaccard over added patch lines.
- **Flag rule:** requirement similarity >= 0.6 or patch similarity >= 0.5. File overlap is reported but not treated as duplication on its own, because distinct challenges may target the same module.

## Exact duplicates

None.

## Limitations

- Lexical similarity is a proxy; it can miss semantic duplicates phrased differently and can over-flag shared vocabulary.
- No embedding or LLM-assisted semantic comparison is claimed in this offline run.
