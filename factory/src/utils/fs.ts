import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';

export const DEFAULT_EXCLUDED_DIRS = [
  '.git',
  'node_modules',
  'dist',
  'build',
  'coverage',
  '.next',
  '.nuxt',
  '.cache',
  '.venv',
  'venv',
  '__pycache__',
  '.pytest_cache',
  '.mypy_cache',
  '.turbo',
  '.idea',
  '.vscode',
  'pgdata',
  'pglogs',
];

export const BINARY_EXTENSIONS = [
  '.png', '.jpg', '.jpeg', '.gif', '.webp', '.ico', '.pdf', '.zip', '.gz', '.tar',
  '.woff', '.woff2', '.ttf', '.eot', '.mp4', '.mp3', '.wasm', '.exe', '.dll',
  '.so', '.dylib', '.class', '.jar', '.pyc', '.db', '.sqlite',
];

export function ensureDir(dir: string): void {
  fs.mkdirSync(dir, { recursive: true });
}

export function exists(target: string): boolean {
  return fs.existsSync(target);
}

export function isDirectory(target: string): boolean {
  try {
    return fs.statSync(target).isDirectory();
  } catch {
    return false;
  }
}

export function readText(file: string): string {
  return fs.readFileSync(file, 'utf8');
}

export function readJsonFile<T = unknown>(file: string): T {
  return JSON.parse(readText(file)) as T;
}

export function writeText(file: string, content: string): void {
  ensureDir(path.dirname(file));
  fs.writeFileSync(file, content, 'utf8');
}

export function writeJson(file: string, value: unknown): void {
  writeText(file, JSON.stringify(value, null, 2) + '\n');
}

/** Resolve `child` inside `parent`; throws on traversal or absolute escape. */
export function resolveInside(parent: string, child: string): string {
  if (path.isAbsolute(child)) {
    throw new Error(`Refusing absolute path '${child}' inside '${parent}'`);
  }
  const base = path.resolve(parent);
  const resolved = path.resolve(base, child);
  const relative = path.relative(base, resolved);
  if (relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative))) {
    return resolved;
  }
  throw new Error(`Path traversal detected: '${child}' escapes '${parent}'`);
}

export interface WalkOptions {
  excludedDirs?: string[];
  excludedFiles?: string[];
  maxFiles?: number;
  followSymlinks?: boolean;
}

export interface WalkedFile {
  relativePath: string;
  absolutePath: string;
  size: number;
  extension: string;
  isBinary: boolean;
}

export function isProbablyBinary(file: string): boolean {
  const ext = path.extname(file).toLowerCase();
  if (BINARY_EXTENSIONS.includes(ext)) return true;
  try {
    const fd = fs.openSync(file, 'r');
    const buffer = Buffer.alloc(1024);
    const read = fs.readSync(fd, buffer, 0, buffer.length, 0);
    fs.closeSync(fd);
    for (let index = 0; index < read; index += 1) {
      if (buffer[index] === 0) return true;
    }
    return false;
  } catch {
    return true;
  }
}

export function walkFiles(root: string, options: WalkOptions = {}): WalkedFile[] {
  const excludedDirs = new Set(options.excludedDirs ?? DEFAULT_EXCLUDED_DIRS);
  const excludedFiles = new Set(options.excludedFiles ?? []);
  const maxFiles = options.maxFiles ?? 20000;
  const results: WalkedFile[] = [];

  const visit = (dir: string): void => {
    if (results.length >= maxFiles) return;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      if (results.length >= maxFiles) return;
      const absolute = path.join(dir, entry.name);
      if (entry.isSymbolicLink()) {
        if (!options.followSymlinks) continue;
      } else if (entry.isDirectory()) {
        if (excludedDirs.has(entry.name)) continue;
        visit(absolute);
        continue;
      }
      if (!entry.isFile() && !(entry.isSymbolicLink() && options.followSymlinks)) continue;
      if (excludedFiles.has(entry.name)) continue;
      let size = 0;
      try {
        size = fs.statSync(absolute).size;
      } catch {
        size = 0;
      }
      results.push({
        relativePath: path.relative(root, absolute).split(path.sep).join('/'),
        absolutePath: absolute,
        size,
        extension: path.extname(entry.name).toLowerCase(),
        isBinary: isProbablyBinary(absolute),
      });
    }
  };

  visit(path.resolve(root));
  return results;
}

/** Copy a tree, excluding directories. Symlinks are skipped by default. */
export async function copyTree(
  source: string,
  destination: string,
  options: { excludedDirs?: string[] } = {}
): Promise<void> {
  const excluded = new Set(options.excludedDirs ?? DEFAULT_EXCLUDED_DIRS);
  const sourceRoot = path.resolve(source);
  const destRoot = path.resolve(destination);
  if (destRoot === sourceRoot || destRoot.startsWith(sourceRoot + path.sep)) {
    throw new Error('Destination must not be inside the source tree');
  }
  await fsp.mkdir(destRoot, { recursive: true });
  await fsp.cp(sourceRoot, destRoot, {
    recursive: true,
    force: true,
    filter: (src) => {
      const base = path.basename(src);
      if (src === sourceRoot) return true;
      const stat = fs.lstatSync(src);
      if (stat.isSymbolicLink()) return false;
      return !(stat.isDirectory() && excluded.has(base));
    },
  });
}

export async function removeTree(target: string): Promise<void> {
  await fsp.rm(path.resolve(target), { recursive: true, force: true });
}

export function listDir(dir: string): string[] {
  try {
    return fs.readdirSync(dir).sort();
  } catch {
    return [];
  }
}
