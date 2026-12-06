import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildInventory, fingerprintRepository } from '../../src/repository/inventory.ts';
import { buildKnowledge } from '../../src/intelligence/extract.ts';
import { generateChallenges } from '../../src/task-generation/generate.ts';
import { repeatChallenge } from '../../src/repeatability/repeat.ts';
import { detectSandbox } from '../../src/sandbox/index.ts';
import { readGitState } from '../../src/repository/discover.ts';
import { fileURLToPath } from 'node:url';

const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const REPO = process.env.CTF_TARGET_REPO;
const DB_URL = process.env.CTF_DB_URL;

test(
  'repeated validation produces identical outcomes',
  { skip: !REPO || !DB_URL ? 'Set CTF_TARGET_REPO and CTF_DB_URL to run the repeatability test.' : false, timeout: 1_200_000 },
  async () => {
    const out = fs.mkdtempSync(path.join(os.tmpdir(), 'ctf-repeat-'));
    try {
      const git = await readGitState(REPO!);
      const inventory = buildInventory(REPO!);
      const outcome = await generateChallenges({
        repoRoot: REPO!,
        seedRoot: path.join(PROJECT_ROOT, 'seeds'),
        templateRoot: path.join(PROJECT_ROOT, 'templates'),
        outRoot: out,
        count: 1,
        inventory,
        knowledge: buildKnowledge(inventory),
        baselineRevision: git.revision,
        snapshotHash: fingerprintRepository(inventory).hash,
        provider: { name: 'deterministic-catalog', model: null, mode: 'deterministic-catalog' },
      });
      assert.equal(outcome.generated.length, 1);
      const result = await repeatChallenge({
        bundleDir: outcome.generated[0].directory,
        repoPath: REPO!,
        dbUrl: DB_URL!,
        workRoot: path.join(out, 'work'),
        sandbox: await detectSandbox(),
        allowLocal: true,
        runs: 2,
      });
      assert.equal(result.consistent, true, result.notes.join('; '));
      assert.equal(result.runs.length, 2);
      assert.ok(result.runs.every((run) => run.absentStatus === 'BASELINE_CONFIRMED_ABSENT'));
      assert.ok(result.runs.every((run) => run.presentStatus === 'UPDATED_FEATURE_VERIFIED'));
    } finally {
      fs.rmSync(out, { recursive: true, force: true });
    }
  }
);
