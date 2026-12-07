# Repeatability Report

Two independent generations were run from the same pinned baseline with the same seed (probing disabled so the comparison measures generation determinism, not test timing).

- Seed: `pnc-innodata-2026`
- Byte-identical task trees: **True**
- Shipped tasks match a fresh generation (excluding probe-derived counts/manifests): **True**
- Differing paths: none
- Refresh diffs: none

Probe-derived F2P/P2P manifests are deterministic test-name lists; the local Harbor-contract harness re-runs them on every validation to confirm they still match the generated tests.
