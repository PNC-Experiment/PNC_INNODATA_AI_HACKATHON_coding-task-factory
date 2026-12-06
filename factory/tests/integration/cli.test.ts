import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { main } from '../../src/cli/main.ts';
import { makeFixtureRepo, removeFixtureRepo } from '../fixtures/repo.ts';

function capture() {
  const out: string[] = [];
  const err: string[] = [];
  return {
    io: { cwd: process.cwd(), stdout: (text: string) => out.push(text), stderr: (text: string) => err.push(text) },
    out,
    err,
  };
}

test('ctf inspect writes a machine-readable report', async () => {
  const repo = makeFixtureRepo();
  const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ctf-inspect-'));
  try {
    const captured = capture();
    const code = await main(['inspect', '--repo', repo, '--out', outDir, '--json'], captured.io);
    assert.equal(code, 0);
    const report = JSON.parse(fs.readFileSync(path.join(outDir, 'inspect-latest.json'), 'utf8'));
    assert.equal(report.repository.name, 'fixture-app');
    assert.ok(report.repository.languages.length > 0);
    assert.ok(report.knowledge.routes.length >= 2);
    assert.ok(report.repository.sensitiveFiles.some((entry: any) => entry.path === '.env'));
  } finally {
    removeFixtureRepo(repo);
    fs.rmSync(outDir, { recursive: true, force: true });
  }
});

test('ctf reports usage errors with exit code 2', async () => {
  const captured = capture();
  assert.equal(await main(['inspect'], captured.io), 2);
  assert.match(captured.err.join(''), /--repo is required/);
  assert.equal(await main(['nonsense'], captured.io), 2);
});

test('ctf --help succeeds', async () => {
  const captured = capture();
  assert.equal(await main(['--help'], captured.io), 0);
  assert.match(captured.out.join(''), /Coding Task Factory/);
});
