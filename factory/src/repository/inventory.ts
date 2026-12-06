import path from 'node:path';
import { exists, readJsonFile, walkFiles, type WalkedFile } from '../utils/fs.ts';
import { detectSensitiveFiles } from './secrets.ts';
import { sha256File } from '../utils/hash.ts';
import { stableStringify } from '../utils/json.ts';
import { sha256Text } from '../utils/hash.ts';

export interface PackageManifest {
  name?: string;
  version?: string;
  scripts: Record<string, string>;
  dependencies: Record<string, string>;
  devDependencies: Record<string, string>;
}

export interface RepositoryInventory {
  root: string;
  name: string;
  files: WalkedFile[];
  totalFiles: number;
  totalBytes: number;
  languages: Array<{ language: string; files: number; bytes: number }>;
  manifest: PackageManifest | null;
  frameworks: string[];
  entryPoints: string[];
  testFiles: string[];
  buildSystem: string[];
  commands: { test: string | null; build: string | null; lint: string | null; start: string | null };
  sensitiveFiles: Array<{ path: string; reason: string }>;
  hasNodeModules: boolean;
  hasLockfile: boolean;
}

const LANGUAGE_BY_EXT: Record<string, string> = {
  '.ts': 'TypeScript',
  '.tsx': 'TypeScript (React)',
  '.js': 'JavaScript',
  '.jsx': 'JavaScript (React)',
  '.mjs': 'JavaScript (ESM)',
  '.cjs': 'JavaScript (CommonJS)',
  '.py': 'Python',
  '.go': 'Go',
  '.rs': 'Rust',
  '.java': 'Java',
  '.rb': 'Ruby',
  '.php': 'PHP',
  '.cs': 'C#',
  '.cpp': 'C++',
  '.c': 'C',
  '.sql': 'SQL',
  '.json': 'JSON',
  '.md': 'Markdown',
  '.yml': 'YAML',
  '.yaml': 'YAML',
  '.sh': 'Shell',
  '.css': 'CSS',
  '.html': 'HTML',
};

const FRAMEWORK_SIGNALS: Array<{ name: string; dependencies: string[] }> = [
  { name: 'react', dependencies: ['react'] },
  { name: 'express', dependencies: ['express'] },
  { name: 'next.js', dependencies: ['next'] },
  { name: 'vue', dependencies: ['vue'] },
  { name: 'svelte', dependencies: ['svelte'] },
  { name: 'vite', dependencies: ['vite'] },
  { name: 'socket.io', dependencies: ['socket.io'] },
  { name: 'postgres.js', dependencies: ['postgres'] },
  { name: 'prisma', dependencies: ['@prisma/client', 'prisma'] },
  { name: 'jest', dependencies: ['jest'] },
  { name: 'vitest', dependencies: ['vitest'] },
  { name: 'mocha', dependencies: ['mocha'] },
  { name: 'playwright', dependencies: ['@playwright/test', 'playwright'] },
  { name: 'fastapi', dependencies: ['fastapi'] },
  { name: 'django', dependencies: ['django'] },
  { name: 'flask', dependencies: ['flask'] },
];

const ENTRY_POINT_CANDIDATES = [
  'server.ts', 'server.js', 'index.ts', 'index.js', 'main.ts', 'main.js',
  'src/main.tsx', 'src/main.ts', 'src/index.ts', 'src/index.js',
  'app.py', 'main.py', 'manage.py', 'cmd/server/main.go',
];

const TEST_PATTERNS = [
  /\.test\.[cm]?[jt]sx?$/,
  /\.spec\.[cm]?[jt]sx?$/,
  /(^|\/)tests?\//,
  /(^|\/)__tests__\//,
  /(^|\/)test_[^/]+\.py$/,
  /_test\.go$/,
];

export function isTestFile(relativePath: string): boolean {
  return TEST_PATTERNS.some((pattern) => pattern.test(relativePath));
}

export function readPackageManifest(root: string): PackageManifest | null {
  const manifestPath = path.join(root, 'package.json');
  if (!exists(manifestPath)) return null;
  try {
    const raw = readJsonFile<Record<string, unknown>>(manifestPath);
    return {
      name: typeof raw.name === 'string' ? raw.name : undefined,
      version: typeof raw.version === 'string' ? raw.version : undefined,
      scripts: (raw.scripts as Record<string, string>) ?? {},
      dependencies: (raw.dependencies as Record<string, string>) ?? {},
      devDependencies: (raw.devDependencies as Record<string, string>) ?? {},
    };
  } catch {
    return null;
  }
}

export function buildInventory(root: string): RepositoryInventory {
  const files = walkFiles(root);
  const languageTotals = new Map<string, { files: number; bytes: number }>();
  for (const file of files) {
    const language = LANGUAGE_BY_EXT[file.extension] ?? (file.extension ? file.extension.slice(1) : 'other');
    const current = languageTotals.get(language) ?? { files: 0, bytes: 0 };
    current.files += 1;
    current.bytes += file.size;
    languageTotals.set(language, current);
  }
  const languages = [...languageTotals.entries()]
    .map(([language, totals]) => ({ language, ...totals }))
    .sort((a, b) => b.bytes - a.bytes);

  const manifest = readPackageManifest(root);
  const allDeps = manifest
    ? { ...manifest.dependencies, ...manifest.devDependencies }
    : {};
  const frameworks = FRAMEWORK_SIGNALS
    .filter((signal) => signal.dependencies.some((dependency) => dependency in allDeps))
    .map((signal) => signal.name);

  const relativePaths = new Set(files.map((file) => file.relativePath));
  const entryPoints = ENTRY_POINT_CANDIDATES.filter((candidate) => relativePaths.has(candidate));
  const testFiles = files.map((file) => file.relativePath).filter(isTestFile);

  const buildSystem: string[] = [];
  if (relativePaths.has('package-lock.json')) buildSystem.push('npm');
  if (relativePaths.has('yarn.lock')) buildSystem.push('yarn');
  if (relativePaths.has('pnpm-lock.yaml')) buildSystem.push('pnpm');
  if (relativePaths.has('requirements.txt') || relativePaths.has('pyproject.toml')) buildSystem.push('python');
  if (relativePaths.has('Dockerfile')) buildSystem.push('docker');
  if (relativePaths.has('Makefile')) buildSystem.push('make');

  const scripts = manifest?.scripts ?? {};
  return {
    root,
    name: manifest?.name ?? path.basename(root),
    files,
    totalFiles: files.length,
    totalBytes: files.reduce((sum, file) => sum + file.size, 0),
    languages,
    manifest,
    frameworks,
    entryPoints,
    testFiles,
    buildSystem,
    commands: {
      test: scripts.test ?? null,
      build: scripts.build ?? null,
      lint: scripts.lint ?? scripts.typecheck ?? null,
      start: scripts.start ?? scripts.dev ?? scripts['dev:server'] ?? null,
    },
    sensitiveFiles: detectSensitiveFiles(files),
    hasNodeModules: exists(path.join(root, 'node_modules')),
    hasLockfile: ['package-lock.json', 'yarn.lock', 'pnpm-lock.yaml'].some((name) => relativePaths.has(name)),
  };
}

/**
 * Content-addressed snapshot fingerprint over every non-binary, non-sensitive
 * file (sorted by path). Sensitive files are recorded by path only.
 */
export function fingerprintRepository(inventory: RepositoryInventory): {
  hash: string;
  fileCount: number;
  excludedSensitive: string[];
} {
  const sensitive = new Set(inventory.sensitiveFiles.map((entry) => entry.path));
  const rows: string[] = [];
  for (const file of inventory.files) {
    if (file.isBinary || sensitive.has(file.relativePath)) continue;
    rows.push(`${file.relativePath}\u0000${sha256File(file.absolutePath)}`);
  }
  rows.sort();
  return {
    hash: sha256Text(stableStringify({ files: rows })),
    fileCount: rows.length,
    excludedSensitive: [...sensitive].sort(),
  };
}
