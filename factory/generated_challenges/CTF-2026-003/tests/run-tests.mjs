#!/usr/bin/env node
/**
 * Acceptance-suite wrapper for CTF-2026-003.
 *
 * The change-specific tester is the acceptance suite for this challenge. This
 * wrapper exists so the suite can be run with one command:
 *
 *   node tests/run-tests.mjs --target <repository> --db-url <postgres-url>
 *
 * It runs the tester in `present` mode, which executes every acceptance,
 * edge, security and regression check. Exit codes are the tester's.
 */
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const tester = path.join(here, '..', 'tester', 'verify.mjs');

const args = process.argv.slice(2);
const allowed = new Set(['--target', '--db-url', '--report-dir', '--allow-non-disposable-db']);
const forwarded = [];
for (let index = 0; index < args.length; index += 1) {
  const arg = args[index];
  if (!allowed.has(arg)) {
    console.error(`Unknown argument: ${arg}`);
    process.exit(3);
  }
  forwarded.push(arg);
  if (!arg.startsWith('--allow')) {
    const value = args[index + 1];
    if (!value) {
      console.error(`Missing value for ${arg}`);
      process.exit(3);
    }
    forwarded.push(value);
    index += 1;
  }
}
if (!forwarded.includes('--target') || !forwarded.includes('--db-url')) {
  console.error('Usage: node tests/run-tests.mjs --target <repository> --db-url <postgres-url> [--report-dir <dir>]');
  process.exit(3);
}

const result = spawnSync(process.execPath, [tester, ...forwarded, '--expect', 'present'], { stdio: 'inherit' });
process.exit(result.status ?? 2);
