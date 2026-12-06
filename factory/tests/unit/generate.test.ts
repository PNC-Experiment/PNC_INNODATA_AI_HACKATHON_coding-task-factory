import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildInventory } from '../../src/repository/inventory.ts';
import { buildKnowledge } from '../../src/intelligence/extract.ts';
import { generateChallenges } from '../../src/task-generation/generate.ts';
import { loadSeeds, checkGrounding } from '../../src/task-generation/catalog.ts';
import { validateChallenge } from '../../src/task-generation/schema.ts';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(HERE, '..', '..');

function makeAnchorRepo(): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ctf-anchor-'));
  fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ name: 'anchor-app', scripts: { test: 'node --test' }, dependencies: { express: '^5' } }));
  fs.writeFileSync(path.join(root, 'server.ts'), "console.log('anchor');\n");
  const contents = new Map<string, string[]>();
  for (const loaded of loadSeeds(path.join(PROJECT_ROOT, 'seeds'))) {
    const files = new Set([loaded.seed.anchor.file, ...loaded.seed.evidence.map((entry) => entry.file)]);
    for (const relative of files) {
      const lines = contents.get(relative) ?? [];
      if (relative === loaded.seed.anchor.file) lines.push(...loaded.seed.anchor.mustContain);
      else lines.push(`// evidence for ${loaded.seed.taskId}`);
      contents.set(relative, lines);
    }
  }
  for (const [relative, lines] of contents) {
    const absolute = path.join(root, relative);
    fs.mkdirSync(path.dirname(absolute), { recursive: true });
    fs.writeFileSync(absolute, lines.join('\n') + '\n');
  }
  return root;
}

test('every seed grounds against a repository containing its anchors', () => {
  const root = makeAnchorRepo();
  try {
    for (const loaded of loadSeeds(path.join(PROJECT_ROOT, 'seeds'))) {
      const result = checkGrounding(loaded.seed, root);
      assert.equal(result.grounded, true, `${loaded.seed.taskId}: ${result.reasons.join('; ')}`);
    }
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('a seed is rejected when its feature is already implemented', () => {
  const root = makeAnchorRepo();
  try {
    const loaded = loadSeeds(path.join(PROJECT_ROOT, 'seeds'))[0];
    fs.appendFileSync(path.join(root, loaded.seed.anchor.file), `\n${loaded.seed.anchor.mustNotContain[0]}\n`);
    const result = checkGrounding(loaded.seed, root);
    assert.equal(result.grounded, false);
    assert.ok(result.reasons.some((reason) => reason.includes('already present')));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('generation writes complete bundles with schema-valid tasks and standalone testers', async () => {
  const root = makeAnchorRepo();
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'ctf-out-'));
  try {
    const inventory = buildInventory(root);
    const knowledge = buildKnowledge(inventory);
    const outcome = await generateChallenges({
      repoRoot: root,
      seedRoot: path.join(PROJECT_ROOT, 'seeds'),
      templateRoot: path.join(PROJECT_ROOT, 'templates'),
      outRoot: out,
      count: 4,
      inventory,
      knowledge,
      baselineRevision: null,
      snapshotHash: 'fixture-snapshot',
      provider: { name: 'deterministic-catalog', model: null, mode: 'deterministic-catalog' },
    });
    assert.equal(outcome.generated.length, 4);
    assert.equal(outcome.skipped.length, 0);
    for (const generated of outcome.generated) {
      const task = JSON.parse(fs.readFileSync(path.join(generated.directory, 'challenge', 'task.json'), 'utf8'));
      assert.deepEqual(validateChallenge(task), []);
      for (const relative of ['challenge/TASK.md', 'challenge/requirements.md', 'reference/solution.patch', 'reference/solution-manifest.json', 'tester/verify.mjs', 'tester/engine.mjs', 'tester/checks.mjs', 'tester/README.md', 'tester/verification-manifest.json', 'tests/test-manifest.json', 'tests/run-tests.mjs', 'bundle-manifest.json']) {
        assert.ok(fs.existsSync(path.join(generated.directory, relative)), `${generated.taskId} missing ${relative}`);
      }
      const manifest = JSON.parse(fs.readFileSync(path.join(generated.directory, 'tester', 'verification-manifest.json'), 'utf8'));
      assert.equal(manifest.challengeId, generated.taskId);
      assert.ok(manifest.acceptanceCriteria.length > 0);
    }
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
    fs.rmSync(out, { recursive: true, force: true });
  }
});

test('generation skips a seed when the count limit is reached', async () => {
  const root = makeAnchorRepo();
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'ctf-out-'));
  try {
    const inventory = buildInventory(root);
    const outcome = await generateChallenges({
      repoRoot: root,
      seedRoot: path.join(PROJECT_ROOT, 'seeds'),
      templateRoot: path.join(PROJECT_ROOT, 'templates'),
      outRoot: out,
      count: 2,
      inventory,
      knowledge: buildKnowledge(inventory),
      baselineRevision: null,
      snapshotHash: 'fixture-snapshot',
      provider: { name: 'deterministic-catalog', model: null, mode: 'deterministic-catalog' },
    });
    assert.equal(outcome.generated.length, 2);
    assert.equal(outcome.skipped.length, 2);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
    fs.rmSync(out, { recursive: true, force: true });
  }
});
