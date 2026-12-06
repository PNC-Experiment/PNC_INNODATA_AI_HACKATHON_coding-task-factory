import path from 'node:path';
import { readText } from '../utils/fs.ts';
import { runCommand } from '../utils/process.ts';

export interface PatchPath {
  path: string;
  kind: 'modify' | 'add' | 'delete';
}

/** Extract the paths a unified diff touches (git-style or plain unified). */
export function extractPatchPaths(patchText: string): PatchPath[] {
  const found = new Map<string, PatchPath>();
  const lines = patchText.split('\n');
  // Hunk content lines can themselves begin with '---' or '+++', so a header
  // pair is only recognised outside a hunk (i.e. before the next @@ marker or
  // after a diff --git line).
  let inHunk = false;
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const gitMatch = line.match(/^diff --git a\/(.+?) b\/(.+)$/);
    if (gitMatch) {
      found.set(gitMatch[2], { path: gitMatch[2], kind: 'modify' });
      inHunk = false;
      continue;
    }
    if (line.startsWith('@@')) {
      inHunk = true;
      continue;
    }
    if (inHunk) continue;
    const minus = line.match(/^--- (?:a\/)?(.+)$/);
    const plus = lines[index + 1]?.match(/^\+\+\+ (?:b\/)?(.+)$/);
    if (minus && plus) {
      const from = minus[1];
      const to = plus[1];
      if (to === '/dev/null') found.set(from, { path: from, kind: 'delete' });
      else if (from === '/dev/null') found.set(to, { path: to, kind: 'add' });
      else found.set(to, { path: to, kind: 'modify' });
      index += 1;
    }
  }
  return [...found.values()].sort((a, b) => a.path.localeCompare(b.path));
}

export interface PatchPolicy {
  allowedPaths: string[];
  protectedPaths: string[];
}

export interface PatchValidation {
  valid: boolean;
  paths: PatchPath[];
  violations: string[];
}

/** Structural policy check: no traversal, absolute paths, protected files. */
export function validatePatchPolicy(patchText: string, policy: PatchPolicy): PatchValidation {
  const paths = extractPatchPaths(patchText);
  const violations: string[] = [];
  if (paths.length === 0) violations.push('patch touches no files');

  for (const entry of paths) {
    if (path.isAbsolute(entry.path) || entry.path.startsWith('/')) {
      violations.push(`absolute path not allowed: ${entry.path}`);
      continue;
    }
    const normalised = path.posix.normalize(entry.path);
    if (normalised.startsWith('..') || normalised.includes('../')) {
      violations.push(`path traversal not allowed: ${entry.path}`);
      continue;
    }
    if (!policy.allowedPaths.some((allowed) => normalised === allowed || normalised.startsWith(allowed.replace(/\/$/, '') + '/'))) {
      violations.push(`outside allowed scope: ${entry.path}`);
    }
    if (policy.protectedPaths.some((protectedPath) => normalised === protectedPath || normalised.startsWith(protectedPath.replace(/\/$/, '') + '/'))) {
      violations.push(`touches protected path: ${entry.path}`);
    }
  }
  return { valid: violations.length === 0, paths, violations };
}

export interface ApplyResult {
  applied: boolean;
  stdout: string;
  stderr: string;
}

/**
 * Apply a patch inside `repoDir` using `git apply` (works outside a git
 * repository). Runs a dry run first; never leaves a half-applied tree.
 */
export async function applyPatch(repoDir: string, patchFile: string): Promise<ApplyResult> {
  const check = await runCommand('git', ['apply', '--check', '--whitespace=nowarn', patchFile], { cwd: repoDir, timeoutMs: 30_000 });
  if (check.code !== 0) {
    return { applied: false, stdout: check.stdout, stderr: check.stderr };
  }
  const applied = await runCommand('git', ['apply', '--whitespace=nowarn', patchFile], { cwd: repoDir, timeoutMs: 30_000 });
  return { applied: applied.code === 0, stdout: applied.stdout, stderr: applied.stderr };
}

export function readPatch(patchFile: string): string {
  return readText(patchFile);
}
