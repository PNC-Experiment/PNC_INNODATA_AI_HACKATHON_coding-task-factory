# Demo script

A reproducible end-to-end demonstration of the factory.

## Prerequisites

- Node.js 22.18+ (`node --version` verified on 22.23.5).
- A target repository with dependencies installed (`npm ci`).
- A **disposable** PostgreSQL database (name starts with `ctf_verify`).
- Run from `coding-task-factory/`.

In the workspace session the target was
`../Sample_RUN_1/baseline_worktree` (baseline
`45eda35c5a68ee3d33917479d6da7f30c3b6c28f`) and the database
`postgres://postgres@127.0.0.1:55432/ctf_verify_1`.

## One-command demo

```bash
./scripts/demo.sh "$CTF_TARGET_REPO" "$CTF_DB_URL" 4
```

## Step-by-step (what the script does and what you should see)

1. **Inspect**
   ```bash
   node bin/ctf.js inspect --repo "$CTF_TARGET_REPO"
   ```
   Prints the repository name, git revision, snapshot fingerprint, frameworks,
   route/table/symbol counts and sensitive files. Writes
   `reports/inspect-latest.json`.

2. **Generate**
   ```bash
   node bin/ctf.js generate --repo "$CTF_TARGET_REPO" --count 4
   ```
   Prints the four generated bundle paths and any skipped seeds with reasons.

3. **Validate** (per bundle)
   ```bash
   node bin/ctf.js validate --challenge generated_challenges/CTF-2026-001 \
     --repo "$CTF_TARGET_REPO" --db-url "$CTF_DB_URL" --unsafe-local
   ```
   Expected: `"verdict": "VALIDATED"` with
   `BASELINE_CONFIRMED_ABSENT`, `UPDATED_FEATURE_VERIFIED`, and a mutation run
   rejected by the tester.

4. **Compare**
   ```bash
   node bin/ctf.js compare --batch generated_challenges
   ```
   Expected: `verdict: DISTINCT` with pairwise Jaccard metrics.

5. **Repeat**
   ```bash
   node bin/ctf.js repeat --challenge generated_challenges/CTF-2026-001 \
     --repo "$CTF_TARGET_REPO" --db-url "$CTF_DB_URL" --runs 2 --unsafe-local
   ```
   Expected: `"consistent": true`.

6. **Gates**
   ```bash
   node bin/ctf.js gates
   ```
   Expected: FC1–FC7 and FC9 `VERIFIED`, FC8 `PARTIAL` (no container runtime).

## Standalone tester demo

```bash
# The generated tester works without the factory:
node generated_challenges/CTF-2026-001/tester/verify.mjs \
  --target "$CTF_TARGET_REPO" --expect absent --db-url "$CTF_DB_URL"
# exit 0, BASELINE_CONFIRMED_ABSENT

node generated_challenges/CTF-2026-001/tester/verify.mjs \
  --target "$CTF_TARGET_REPO" --expect present --db-url "$CTF_DB_URL"
# exit 1 on the baseline, FEATURE_NOT_PRESENT (negative control)
```

## Recorded demo results (this session)

| Step | Result |
|---|---|
| Inspect | 111 files, TypeScript, snapshot `530c51…`, 52 routes, 26 tables |
| Generate | 4 bundles, 0 skipped |
| Validate | 4/4 `VALIDATED` |
| Compare | `DISTINCT` |
| Repeat | 4/4 consistent (2 runs each) |
| Gates | 8 VERIFIED, 1 PARTIAL |
