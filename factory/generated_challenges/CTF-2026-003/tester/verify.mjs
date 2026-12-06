#!/usr/bin/env node
/**
 * Change-specific tester entry point for CTF-2026-003 - Neutralise spreadsheet formula injection in exports.
 *
 * Usage:
 *   node verify.mjs --target <repository> --expect absent|present --db-url <postgres-url> [--report-dir <dir>]
 *
 * Exit codes: 0 expectation verified, 1 expectation not met, 2 inconclusive,
 * 3 tester misuse. See README.md for the full contract.
 */
import { runVerifier } from './engine.mjs';
import { CHALLENGE, createChecks } from './checks.mjs';

process.exitCode = await runVerifier({
  challenge: CHALLENGE,
  createChecks,
  argv: process.argv.slice(2),
});
