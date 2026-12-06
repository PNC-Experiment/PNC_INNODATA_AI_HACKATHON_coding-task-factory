import { test } from 'node:test';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { buildInventory, fingerprintRepository } from '../../src/repository/inventory.ts';
import { makeFixtureRepo, removeFixtureRepo } from '../fixtures/repo.ts';

test('inventory detects languages, frameworks, tests, entry points and sensitive files', () => {
  const root = makeFixtureRepo();
  try {
    const inventory = buildInventory(root);
    assert.ok(inventory.languages.some((entry) => entry.language.startsWith('TypeScript')));
    assert.ok(inventory.frameworks.includes('express'));
    assert.ok(inventory.frameworks.includes('react'));
    assert.deepEqual(inventory.entryPoints, ['server.ts']);
    assert.ok(inventory.testFiles.includes('tests/widget.test.ts'));
    assert.equal(inventory.commands.test, 'node --test');
    const sensitive = inventory.sensitiveFiles.map((entry) => entry.path);
    assert.ok(sensitive.includes('.env'), 'the .env file must be flagged');
  } finally {
    removeFixtureRepo(root);
  }
});

test('snapshot fingerprint is deterministic and excludes sensitive files', () => {
  const root = makeFixtureRepo();
  try {
    const inventory = buildInventory(root);
    const first = fingerprintRepository(inventory);
    const second = fingerprintRepository(buildInventory(root));
    assert.equal(first.hash, second.hash);
    assert.ok(first.excludedSensitive.includes('.env'));
  } finally {
    removeFixtureRepo(root);
  }
});

test('snapshot fingerprint changes when source changes', () => {
  const root = makeFixtureRepo();
  try {
    const before = fingerprintRepository(buildInventory(root));
    const file = `${root}/server/services/widget.service.ts`;
    fs.appendFileSync(file, '\nexport const changed = true;\n');
    const after = fingerprintRepository(buildInventory(root));
    assert.notEqual(before.hash, after.hash);
  } finally {
    removeFixtureRepo(root);
  }
});
