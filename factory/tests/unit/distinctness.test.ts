import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { compareChallenges } from '../../src/distinctness/compare.ts';
import { writeJson } from '../../src/utils/fs.ts';

function makeBundle(root: string, id: string, files: string[], requirement: string, checkNames: string[], patchLines: string): void {
  const dir = path.join(root, id);
  fs.mkdirSync(path.join(dir, 'challenge'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'reference'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'tester'), { recursive: true });
  writeJson(path.join(dir, 'challenge', 'task.json'), {
    taskId: id,
    title: requirement.slice(0, 40),
    description: requirement,
    requirements: { functional: [{ id: 'FR-1', statement: requirement }], nonFunctional: [{ id: 'NFR-1', statement: 'bounded' }] },
    acceptanceCriteria: [{ id: 'AC1', description: requirement, expectedBehaviour: requirement, verificationMethod: 'http', checkIds: ['A1'] }],
    scope: { affectedModules: files, allowedPaths: ['server/'], protectedPaths: ['tests/'] },
  });
  fs.writeFileSync(path.join(dir, 'tester', 'checks.mjs'), checkNames.map((name, index) => `add({ id: 'A${index + 1}', category: 'acceptance', name: '${name}', run: async () => ({}) });`).join('\n'));
  fs.writeFileSync(path.join(dir, 'reference', 'solution.patch'), `diff --git a/x b/x\n--- a/x\n+++ b/x\n@@ -1 +1 @@\n-old\n${patchLines.split('\n').map((line) => `+${line}`).join('\n')}\n`);
}

test('near-duplicate challenges are flagged and identical patches detected as duplicates', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ctf-distinct-'));
  try {
    const sameRequirement = 'Reject leave review when the note is missing and return a clear error';
    const sameChecks = ['Rejection without note is refused', 'Malformed leave id is a client error'];
    const samePatch = 'if (!note) return badRequest();\nvalidateLeaveId(id);';
    makeBundle(root, 'CTF-2026-001', ['server/leave.ts'], sameRequirement, sameChecks, samePatch);
    makeBundle(root, 'CTF-2026-002', ['server/leave.ts'], sameRequirement, sameChecks, samePatch);
    makeBundle(root, 'CTF-2026-003', ['server/export.ts'], 'Neutralise spreadsheet formula injection in exported cells', ['CSV prefix neutralised', 'XLSX keeps numbers numeric'], 'sanitize(cell);\nexportToCsv(rows);');

    const report = compareChallenges(root);
    assert.equal(report.summary.tasks, 3);
    assert.equal(report.summary.verdict, 'DUPLICATE');
    assert.ok(report.exactDuplicates.some((entry) => entry.a === 'CTF-2026-001' && entry.b === 'CTF-2026-002'));
    const pair = report.pairs.find((entry) => entry.a === 'CTF-2026-001' && entry.b === 'CTF-2026-002');
    assert.ok(pair && pair.flagged);
    const unrelated = report.pairs.find((entry) => (entry.a === 'CTF-2026-001' && entry.b === 'CTF-2026-003'));
    assert.ok(unrelated && !unrelated.flagged);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
