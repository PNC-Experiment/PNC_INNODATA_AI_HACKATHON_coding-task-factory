import path from 'node:path';
import { DEFAULT_EXCLUDED_DIRS, exists, isDirectory } from '../utils/fs.ts';
import { UsageError } from '../core/errors.ts';
import { runCommand } from '../utils/process.ts';

export interface GitState {
  isGit: boolean;
  revision: string | null;
  branch: string | null;
  dirty: boolean;
  changedFiles: string[];
  error?: string;
}

export function resolveRepositoryRoot(repoPath: string, cwd: string): string {
  const candidate = path.isAbsolute(repoPath) ? repoPath : path.resolve(cwd, repoPath);
  if (!exists(candidate)) throw new UsageError(`Repository path does not exist: ${candidate}`);
  if (!isDirectory(candidate)) throw new UsageError(`Repository path is not a directory: ${candidate}`);
  return path.resolve(candidate);
}

export async function readGitState(root: string): Promise<GitState> {
  const base: GitState = { isGit: false, revision: null, branch: null, dirty: false, changedFiles: [] };
  if (!exists(path.join(root, '.git'))) {
    // Could be a linked worktree or a subdirectory of a repo; ask git directly.
    const probe = await runCommand('git', ['-C', root, 'rev-parse', '--is-inside-work-tree'], { timeoutMs: 10_000 });
    if (probe.code !== 0 || probe.stdout.trim() !== 'true') return base;
  }
  const [head, branch, status] = await Promise.all([
    runCommand('git', ['-C', root, 'rev-parse', 'HEAD'], { timeoutMs: 10_000 }),
    runCommand('git', ['-C', root, 'rev-parse', '--abbrev-ref', 'HEAD'], { timeoutMs: 10_000 }),
    runCommand('git', ['-C', root, 'status', '--porcelain'], { timeoutMs: 10_000 }),
  ]);
  if (head.code !== 0) {
    return { ...base, error: head.stderr.trim() || 'git rev-parse failed' };
  }
  // Ignore changes under generated/dependency directories: they are excluded
  // from the repository snapshot, so they must not make the tree look dirty.
  const excluded = new Set(DEFAULT_EXCLUDED_DIRS);
  const changedFiles = status.stdout
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .filter((line) => {
      const filePath = line.slice(3).split(' -> ').pop() ?? '';
      const firstSegment = filePath.split('/')[0];
      return !excluded.has(firstSegment);
    });
  return {
    isGit: true,
    revision: head.stdout.trim(),
    branch: branch.code === 0 ? branch.stdout.trim() : null,
    dirty: changedFiles.length > 0,
    changedFiles,
  };
}
