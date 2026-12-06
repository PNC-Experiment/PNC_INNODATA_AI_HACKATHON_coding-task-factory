import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractPatchPaths, validatePatchPolicy } from '../../src/reference-solution/patch.ts';

const PATCH = `diff --git a/server/services/a.ts b/server/services/a.ts
--- a/server/services/a.ts
+++ b/server/services/a.ts
@@ -1 +1 @@
-old
+new
diff --git a/tests/a.test.ts b/tests/a.test.ts
--- a/tests/a.test.ts
+++ b/tests/a.test.ts
@@ -1 +1 @@
-old
+new
`;

test('extractPatchPaths lists every touched file', () => {
  const paths = extractPatchPaths(PATCH).map((entry) => entry.path).sort();
  assert.deepEqual(paths, ['server/services/a.ts', 'tests/a.test.ts']);
});

test('patch policy rejects protected and out-of-scope files', () => {
  const result = validatePatchPolicy(PATCH, { allowedPaths: ['server/'], protectedPaths: ['tests/'] });
  assert.equal(result.valid, false);
  assert.ok(result.violations.some((violation) => violation.includes('outside allowed scope')));
  assert.ok(result.violations.some((violation) => violation.includes('protected path')));
});

test('patch policy accepts an in-scope patch', () => {
  const onlyService = PATCH.split('diff --git')[1];
  const result = validatePatchPolicy(onlyService, { allowedPaths: ['server/'], protectedPaths: ['tests/'] });
  assert.equal(result.valid, true);
  assert.deepEqual(result.paths.map((entry) => entry.path), ['server/services/a.ts']);
});

test('patch policy rejects absolute paths and traversal', () => {
  const evil = `--- a/../../etc/passwd\n+++ b/../../etc/passwd\n@@ -1 +1 @@\n-a\n+b\n`;
  const result = validatePatchPolicy(evil, { allowedPaths: ['.'], protectedPaths: [] });
  assert.equal(result.valid, false);
  assert.ok(result.violations.some((violation) => violation.includes('traversal')));
});
