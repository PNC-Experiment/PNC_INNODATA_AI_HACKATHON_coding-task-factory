import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readJsonFile } from '../../src/utils/fs.ts';
import { validateChallenge } from '../../src/task-generation/schema.ts';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const VALID = readJsonFile<any>(path.join(HERE, '..', 'fixtures', 'challenge-valid.json'));

test('a real generated challenge passes schema validation', () => {
  assert.deepEqual(validateChallenge(VALID), []);
});

test('schema rejects missing identifiers and empty requirements', () => {
  const broken = JSON.parse(JSON.stringify(VALID));
  broken.taskId = 'not-a-task-id';
  broken.title = '';
  broken.requirements.functional = [];
  broken.acceptanceCriteria = [];
  const issues = validateChallenge(broken);
  const paths = issues.map((issue) => issue.path);
  assert.ok(paths.includes('taskId'));
  assert.ok(paths.includes('title'));
  assert.ok(paths.includes('requirements.functional'));
  assert.ok(paths.includes('acceptanceCriteria'));
});

test('schema rejects duplicate criterion ids and criteria without checks', () => {
  const broken = JSON.parse(JSON.stringify(VALID));
  broken.acceptanceCriteria[1].id = broken.acceptanceCriteria[0].id;
  broken.acceptanceCriteria[0].checkIds = [];
  const issues = validateChallenge(broken);
  assert.ok(issues.some((issue) => issue.message === 'duplicate id'));
  assert.ok(issues.some((issue) => issue.path.endsWith('checkIds')));
});

test('schema rejects non-object input', () => {
  assert.equal(validateChallenge(null)[0].path, '$');
  assert.equal(validateChallenge('nope')[0].path, '$');
});
