import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildInventory } from '../../src/repository/inventory.ts';
import { buildKnowledge } from '../../src/intelligence/extract.ts';
import { generateChallenges } from '../../src/task-generation/generate.ts';
import { validateChallenge } from '../../src/challenge-validation/pipeline.ts';
import { detectSandbox } from '../../src/sandbox/index.ts';
import { readGitState } from '../../src/repository/discover.ts';
import { fingerprintRepository } from '../../src/repository/inventory.ts';
import { fileURLToPath } from 'node:url';

const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const REPO = process.env.CTF_TARGET_REPO;
const DB_URL = process.env.CTF_DB_URL;

test(
  'full challenge validation (baseline absent, reference verified, mutation detected)',
  { skip: !REPO || !DB_URL ? 'Set CTF_TARGET_REPO and CTF_DB_URL to run the end-to-end validation test.' : false, timeout: 900_000 },
  async () => {
    const out = fs.mkdtempSync(path.join(os.tmpdir(), 'ctf-validate-'));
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
      const sandbox = await detectSandbox();
      const summary = await validateChallenge({
        bundleDir: outcome.generated[0].directory,
        repoPath: REPO!,
        dbUrl: DB_URL!,
        workRoot: path.join(out, 'work'),
        sandbox,
        allowLocal: true,
        includeMutation: true,
      });
      assert.equal(summary.verdict, 'VALIDATED', JSON.stringify(summary.reasons));
      assert.equal(summary.baseline.status, 'BASELINE_CONFIRMED_ABSENT');
      assert.equal(summary.reference.status, 'UPDATED_FEATURE_VERIFIED');
      assert.equal(summary.mutation?.status, 'UPDATED_FEATURE_FAILED');
    } finally {
      fs.rmSync(out, { recursive: true, force: true });
    }
  }
);
