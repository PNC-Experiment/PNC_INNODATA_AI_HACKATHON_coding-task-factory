import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { resolveInside } from '../../src/utils/fs.ts';

test('resolveInside accepts relative paths inside the parent', () => {
  const parent = '/tmp/parent';
  assert.equal(resolveInside(parent, 'a/b.txt'), path.join(parent, 'a', 'b.txt'));
});

test('resolveInside rejects traversal and absolute paths', () => {
  assert.throws(() => resolveInside('/tmp/parent', '../escape.txt'), /traversal/i);
  assert.throws(() => resolveInside('/tmp/parent', '/etc/passwd'), /absolute/i);
  assert.throws(() => resolveInside('/tmp/parent', 'a/../../escape'), /traversal/i);
});
