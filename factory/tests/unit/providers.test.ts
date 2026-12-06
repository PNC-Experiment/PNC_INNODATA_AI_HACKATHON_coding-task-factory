import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { resolveProvider } from '../../src/providers/index.ts';
import { stripFactorySecrets } from '../../src/sandbox/index.ts';

test('no provider is resolved without configuration', () => {
  assert.equal(resolveProvider({}), null);
  assert.equal(resolveProvider({ LLM_BASE_URL: 'http://localhost:1234/v1' }), null);
});

test('an OpenAI-compatible provider is resolved when fully configured', () => {
  const provider = resolveProvider({ LLM_BASE_URL: 'http://localhost:1234/v1', LLM_API_KEY: 'test-key', LLM_MODEL: 'local-model' });
  assert.ok(provider);
  assert.equal(provider?.name, 'openai-compatible');
  assert.equal(provider?.model, 'local-model');
  assert.equal(provider?.simulated, false);
});

test('the fixture provider is clearly simulated and reads role fixtures', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ctf-llm-'));
  try {
    fs.writeFileSync(path.join(dir, 'challenge-review.json'), JSON.stringify({ text: '{"decision":"accept","rationale":"ok"}' }));
    const provider = resolveProvider({ LLM_PROVIDER: 'fixture' }, dir);
    assert.ok(provider);
    assert.equal(provider?.simulated, true);
    const response = await provider!.complete({ role: 'challenge-review', system: 's', prompt: 'p', json: true });
    assert.equal(response.simulated, true);
    assert.match(response.text, /accept/);
    await assert.rejects(
      () => provider!.complete({ role: 'task-generation', system: 's', prompt: 'p' }),
      /No fixture/
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('factory provider credentials are stripped from target environments', () => {
  const stripped = stripFactorySecrets({
    PATH: '/usr/bin',
    DATABASE_URL: 'postgres://local',
    JWT_SECRET: 'target-runtime-secret',
    LLM_API_KEY: 'factory-key',
    OPENAI_API_KEY: 'factory-key-2',
    ANTHROPIC_API_KEY: 'factory-key-3',
  });
  assert.equal(stripped.LLM_API_KEY, undefined);
  assert.equal(stripped.OPENAI_API_KEY, undefined);
  assert.equal(stripped.ANTHROPIC_API_KEY, undefined);
  assert.equal(stripped.DATABASE_URL, 'postgres://local');
  assert.equal(stripped.JWT_SECRET, 'target-runtime-secret');
  assert.equal(stripped.PATH, '/usr/bin');
});
