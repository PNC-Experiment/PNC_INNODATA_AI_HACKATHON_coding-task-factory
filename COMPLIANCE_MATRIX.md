# Compliance Matrix

Status is derived from the latest generated evidence. `PASS` means real Harbor 0.25 NOP/Oracle evidence was recorded by GitHub Actions. `PASS (local contract)` means the shipped `tests/test.sh` was executed against a fresh baseline with Harbor's `/repo`, `/tests`, `/logs` and `/solution` contract; real Harbor execution requires Docker and is run by CI.

| Requirement | Status | Evidence |
|---|---|---|
| FC1 pinned repository | PASS | https://github.com/colinhacks/zod @ v4.6.7 / b500a2ee95134f81d74da7911d7378dd2853d042 |
| FC2 five distinct new-feature tasks | PASS | 5 tasks; IDs unique=True |
| FC3 Harbor task package format | PASS | structure=pass; harbor lint=pass |
| FC4 NOP reward 0.0 | PASS (local contract) | Local Harbor contract; real Harbor runs via GitHub Actions |
| FC5 Oracle reward 1.0 | PASS (local contract) | Local Harbor contract; real Harbor runs via GitHub Actions |
| FC6 meaningful variation and distinctness | PASS | 5 families; max patch overlap 0.4667 |
| FC7 repeatability | PASS | byte-identical=True |
| FC8 build and test evidence | PASS (local contract) | Per-task F2P/P2P/mutation logs under evidence/harbor-local; real Harbor artifacts in GitHub Actions |
| FC9 documentation and instruction quality | PASS | README, technical report, task index, per-task instructions |
| FC10 licensing | PASS | MIT (LICENSES/ZOD_LICENSE) |
| Real Docker/Harbor NOP+Oracle | PENDING | GitHub Actions workflow `.github/workflows/harbor.yml` runs on push |
