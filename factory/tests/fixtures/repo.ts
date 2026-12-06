import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/** Build a tiny throwaway repository for unit tests. Caller removes it. */
export function makeFixtureRepo(overrides: { anchorBody?: string; withEnv?: boolean } = {}): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ctf-fixture-'));
  const write = (relative: string, content: string): void => {
    const file = path.join(root, relative);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content, 'utf8');
  };

  write('package.json', JSON.stringify({
    name: 'fixture-app',
    version: '1.0.0',
    type: 'module',
    scripts: { test: 'node --test', build: 'tsc', lint: 'tsc --noEmit', 'dev:server': 'tsx server.ts' },
    dependencies: { express: '^5.0.0', postgres: '^3.4.0', react: '^19.0.0' },
    devDependencies: { tsx: '^4.0.0', typescript: '^7.0.0' },
  }, null, 2));
  write('package-lock.json', '{"lockfileVersion":3}');
  write('server.ts', "import express from 'express';\nconsole.log('fixture server');\n");
  write('server/services/widget.service.ts', overrides.anchorBody ?? [
    '/** @description Widget service. */',
    'export async function getWidgets(schemaName: string) {',
    '  return [{ id: 1 }];',
    '}',
    'export function exportToCSV(rows: unknown[]) {',
    '  return rows.map((row) => String(row)).join(",");',
    '}',
    'export async function getAllStudents(schemaName: string) {',
    '  return [{ id: 1 }];',
    '}',
  ].join('\n'));
  write('server/chief/widget.chief.ts', "import express from 'express';\nconst widgetRouter = express.Router();\nwidgetRouter.get('/widgets', (req, res) => res.json([]));\nwidgetRouter.post('/widgets', (req, res) => res.json({}));\nexport default widgetRouter;\n");
  write('server/chief/leave.chief.ts', 'export async function handleReviewLeave(req: any, res: any) { res.json({}); }\n');
  write('tests/widget.test.ts', "import { test } from 'node:test';\ntest('widget', () => {});\n");
  if (overrides.withEnv !== false) {
    write('.env', 'DATABASE_URL=postgres://user:password@example/db\nJWT_SECRET=fixture-secret-value\n');
  }
  write('node_modules/.package-lock.json', '{}');
  return root;
}

export function removeFixtureRepo(root: string): void {
  fs.rmSync(root, { recursive: true, force: true });
}
