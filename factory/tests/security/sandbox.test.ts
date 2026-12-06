import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detectSandbox, runInSandbox, stripFactorySecrets } from '../../src/sandbox/index.ts';

test('sandbox detection is honest about its isolation level', async () => {
  const sandbox = await detectSandbox();
  assert.ok(['docker', 'local-restricted'].includes(sandbox.backend));
  if (sandbox.backend === 'local-restricted') {
    assert.equal(sandbox.isolationVerified, false);
    assert.ok(sandbox.limitations.some((limitation) => limitation.includes('NOT a security sandbox')));
  }
});

test('local execution is refused unless explicitly allowed', async () => {
  const sandbox = { backend: 'local-restricted' as const, isolationVerified: false, description: '', limitations: [] };
  await assert.rejects(
    () => runInSandbox(process.execPath, ['-e', 'console.log(1)'], { cwd: process.cwd() }, sandbox),
    /local execution was not allowed/
  );
});

test('factory credentials never reach the executed process', async () => {
  const sandbox = { backend: 'local-restricted' as const, isolationVerified: false, description: '', limitations: [] };
  const result = await runInSandbox(
    process.execPath,
    ['-e', 'console.log(process.env.LLM_API_KEY ?? "absent"); console.log(process.env.OPENAI_API_KEY ?? "absent"); console.log(process.env.KEEP_ME ?? "missing")'],
    { cwd: process.cwd(), allowLocal: true, env: { LLM_API_KEY: 'factory-secret', OPENAI_API_KEY: 'factory-secret-2', KEEP_ME: 'visible' }, timeoutMs: 20_000 },
    sandbox
  );
  assert.equal(result.code, 0);
  assert.match(result.stdout, /absent\nabsent\nvisible/);
});

test('stripFactorySecrets keeps target runtime variables', () => {
  const stripped = stripFactorySecrets({ DATABASE_URL: 'postgres://x', PORT: '1', GEMINI_API_KEY: 'secret', AWS_SECRET_ACCESS_KEY: 'secret' });
  assert.equal(stripped.DATABASE_URL, 'postgres://x');
  assert.equal(stripped.PORT, '1');
  assert.equal(stripped.GEMINI_API_KEY, undefined);
  assert.equal(stripped.AWS_SECRET_ACCESS_KEY, undefined);
});
