import path from 'node:path';
import { readText } from '../utils/fs.ts';
import type { RepositoryInventory } from '../repository/inventory.ts';
import { isTestFile } from '../repository/inventory.ts';

export interface EvidenceRef {
  file: string;
  line: number;
  detail?: string;
}

export interface RouteFact extends EvidenceRef {
  method: string;
  routePath: string;
  router: string;
}

export interface TableFact extends EvidenceRef {
  table: string;
}

export interface SymbolFact extends EvidenceRef {
  name: string;
  kind: 'function' | 'class' | 'const';
  exported: boolean;
}

export interface FileFacts {
  path: string;
  lines: number;
  language: string;
  description: string | null;
  exports: string[];
  routes: RouteFact[];
  tables: TableFact[];
  imports: string[];
}

export interface ModuleSummary {
  path: string;
  files: number;
  lines: number;
  descriptions: string[];
}

export interface RepositoryKnowledge {
  repository: {
    name: string;
    root: string;
    languages: Array<{ language: string; files: number; bytes: number }>;
    frameworks: string[];
    entryPoints: string[];
    commands: { test: string | null; build: string | null; lint: string | null; start: string | null };
    testFiles: string[];
  };
  modules: ModuleSummary[];
  files: FileFacts[];
  routes: RouteFact[];
  tables: TableFact[];
  symbols: SymbolFact[];
  riskFlags: Array<{ code: string; severity: string; detail: string; evidence: EvidenceRef[] }>;
}

const CODE_EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.py']);

const ROUTE_PATTERN = /(\w*[Rr]outer|app)\.(get|post|put|patch|delete)\(\s*['"`]([^'"`]+)['"`]/g;
const TABLE_PATTERN = /CREATE\s+TABLE(?:\s+IF\s+NOT\s+EXISTS)?\s+([A-Za-z0-9_${}.]+)/gi;
const EXPORT_FUNCTION_PATTERN = /export\s+(?:async\s+)?function\s+([A-Za-z0-9_]+)/g;
const EXPORT_CONST_PATTERN = /export\s+const\s+([A-Za-z0-9_]+)/g;
const CLASS_PATTERN = /(?:export\s+)?class\s+([A-Za-z0-9_]+)/g;
const IMPORT_PATTERN = /from\s+['"]([^'"]+)['"]/g;
const DESCRIPTION_PATTERN = /@description\s+(.+)/;

function lineOf(text: string, index: number): number {
  return text.slice(0, index).split('\n').length;
}

function cleanTableName(raw: string): string {
  return raw.replace(/\$\{[^}]+\}\.?/g, '').replace(/[`'"]/g, '').trim();
}

export function extractFileFacts(root: string, relativePath: string): FileFacts | null {
  const absolute = path.join(root, relativePath);
  const extension = path.extname(relativePath).toLowerCase();
  if (!CODE_EXTENSIONS.has(extension)) return null;
  let text: string;
  try {
    text = readText(absolute);
  } catch {
    return null;
  }
  const lines = text.split('\n').length;
  const descriptionMatch = text.match(DESCRIPTION_PATTERN);
  const exports: string[] = [];
  const routes: RouteFact[] = [];
  const tables: TableFact[] = [];
  const imports: string[] = [];

  for (const match of text.matchAll(EXPORT_FUNCTION_PATTERN)) {
    exports.push(match[1]);
  }
  for (const match of text.matchAll(EXPORT_CONST_PATTERN)) {
    exports.push(match[1]);
  }
  for (const match of text.matchAll(ROUTE_PATTERN)) {
    routes.push({
      method: match[2].toUpperCase(),
      routePath: match[3],
      router: match[1],
      file: relativePath,
      line: lineOf(text, match.index ?? 0),
    });
  }
  for (const match of text.matchAll(TABLE_PATTERN)) {
    const table = cleanTableName(match[1]);
    if (table) tables.push({ table, file: relativePath, line: lineOf(text, match.index ?? 0) });
  }
  for (const match of text.matchAll(IMPORT_PATTERN)) {
    if (match[1].startsWith('.')) imports.push(match[1]);
  }

  return {
    path: relativePath,
    lines,
    language: extension,
    description: descriptionMatch ? descriptionMatch[1].trim() : null,
    exports,
    routes,
    tables,
    imports,
  };
}

export function extractSymbols(root: string, relativePath: string): SymbolFact[] {
  const extension = path.extname(relativePath).toLowerCase();
  if (!CODE_EXTENSIONS.has(extension)) return [];
  let text = '';
  try {
    text = readText(path.join(root, relativePath));
  } catch {
    return [];
  }
  const facts: SymbolFact[] = [];
  for (const match of text.matchAll(EXPORT_FUNCTION_PATTERN)) {
    facts.push({ name: match[1], kind: 'function', exported: true, file: relativePath, line: lineOf(text, match.index ?? 0) });
  }
  for (const match of text.matchAll(EXPORT_CONST_PATTERN)) {
    facts.push({ name: match[1], kind: 'const', exported: true, file: relativePath, line: lineOf(text, match.index ?? 0) });
  }
  for (const match of text.matchAll(CLASS_PATTERN)) {
    facts.push({ name: match[1], kind: 'class', exported: !/^\s/.test(text.slice(Math.max(0, (match.index ?? 0) - 20), match.index ?? 0)), file: relativePath, line: lineOf(text, match.index ?? 0) });
  }
  return facts;
}

export function buildKnowledge(inventory: RepositoryInventory): RepositoryKnowledge {
  const files: FileFacts[] = [];
  for (const file of inventory.files) {
    if (file.isBinary) continue;
    const facts = extractFileFacts(inventory.root, file.relativePath);
    if (facts) files.push(facts);
  }

  const moduleTotals = new Map<string, { files: number; lines: number; descriptions: string[] }>();
  for (const facts of files) {
    const segments = facts.path.split('/');
    const moduleKey = segments.length > 1 ? `${segments[0]}/${segments.length > 2 ? segments[1] : ''}`.replace(/\/$/, '') : '(root)';
    const current = moduleTotals.get(moduleKey) ?? { files: 0, lines: 0, descriptions: [] };
    current.files += 1;
    current.lines += facts.lines;
    if (facts.description && current.descriptions.length < 4) current.descriptions.push(facts.description);
    moduleTotals.set(moduleKey, current);
  }

  const routes = files.flatMap((facts) => facts.routes);
  const tables = files.flatMap((facts) => facts.tables);
  const symbols = files.flatMap((facts) => extractSymbols(inventory.root, facts.path));

  const riskFlags: RepositoryKnowledge['riskFlags'] = [];
  if (inventory.sensitiveFiles.length > 0) {
    riskFlags.push({
      code: 'SENSITIVE_FILES_PRESENT',
      severity: 'high',
      detail: `${inventory.sensitiveFiles.length} potentially sensitive file(s) present; values were never read`,
      evidence: inventory.sensitiveFiles.map((entry) => ({ file: entry.path, line: 0, detail: entry.reason })),
    });
  }
  const tested = new Set(inventory.testFiles.map((entry) => entry.split('/').slice(-1)[0]));
  const untestedRoutes = routes.filter((route) => {
    const base = path.basename(route.file).replace(/\.[^.]+$/, '');
    return ![...tested].some((name) => name.startsWith(base));
  });
  if (routes.length > 0 && untestedRoutes.length > 0) {
    riskFlags.push({
      code: 'ROUTES_WITHOUT_OBVIOUS_TESTS',
      severity: 'medium',
      detail: `${untestedRoutes.length} of ${routes.length} routes have no obviously associated test file`,
      evidence: untestedRoutes.slice(0, 10).map((route) => ({ file: route.file, line: route.line, detail: `${route.method} ${route.routePath}` })),
    });
  }

  return {
    repository: {
      name: inventory.name,
      root: inventory.root,
      languages: inventory.languages,
      frameworks: inventory.frameworks,
      entryPoints: inventory.entryPoints,
      commands: inventory.commands,
      testFiles: inventory.testFiles,
    },
    modules: [...moduleTotals.entries()]
      .map(([modulePath, totals]) => ({ path: modulePath, ...totals }))
      .sort((a, b) => a.path.localeCompare(b.path)),
    files,
    routes,
    tables,
    symbols,
    riskFlags,
  };
}

function tokenise(text: string): Set<string> {
  const stop = new Set(['the', 'and', 'for', 'with', 'from', 'that', 'this', 'are', 'was', 'not', 'into', 'its', 'all', 'any', 'can', 'has', 'have', 'been', 'will', 'must', 'when', 'then', 'than', 'over', 'under', 'per', 'via', 'use', 'used', 'using', 'one', 'two', 'each', 'only']);
  return new Set(
    text
      .toLowerCase()
      .split(/[^a-z0-9_]+/)
      .filter((word) => word.length > 2 && !stop.has(word))
  );
}

/** Jaccard similarity between two texts, used for requirement/duplicate checks. */
export function textSimilarity(a: string, b: string): number {
  const setA = tokenise(a);
  const setB = tokenise(b);
  if (setA.size === 0 && setB.size === 0) return 1;
  let intersection = 0;
  for (const token of setA) if (setB.has(token)) intersection += 1;
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

export function summariseFile(facts: FileFacts): string {
  const parts = [`${facts.path} (${facts.lines} lines)`];
  if (facts.description) parts.push(`- ${facts.description}`);
  if (facts.exports.length) parts.push(`exports: ${facts.exports.slice(0, 8).join(', ')}`);
  return parts.join(' ');
}
