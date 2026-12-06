#!/usr/bin/env node
/**
 * Generic challenge verification engine.
 *
 * This file is copied into every generated challenge's `tester/` directory by
 * the Coding Task Factory. The challenge-specific checks live in
 * `checks.mjs` next to it; this engine only provides target startup, tenant
 * fixtures, HTTP/SQL helpers, verdict classification and reporting.
 *
 * Exit codes: 0 expectation verified, 1 expectation not met, 2 inconclusive,
 * 3 tester misuse.
 */
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import net from 'node:net';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const VERSION = '1.0.0';
const MAX_CHECK_TIMEOUT_MS = 60_000;
const SERVER_START_TIMEOUT_MS = 60_000;

export class SetupError extends Error {
  constructor(message) {
    super(message);
    this.name = 'SetupError';
  }
}

export class TesterError extends Error {
  constructor(message) {
    super(message);
    this.name = 'TesterError';
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const stamp = () => new Date().toISOString().replace(/[:.]/g, '-');

function parseArgs(argv) {
  const args = { allowNonDisposableDb: false, json: false };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--target' || arg === '--expect' || arg === '--db-url' || arg === '--report-dir') {
      const value = argv[index + 1];
      if (!value || value.startsWith('--')) throw new TesterError(`Missing value for ${arg}`);
      args[arg === '--report-dir' ? 'reportDir' : arg.slice(2)] = value;
      index += 1;
    } else if (arg === '--allow-non-disposable-db') {
      args.allowNonDisposableDb = true;
    } else if (arg === '--json') {
      args.json = true;
    } else if (arg === '--help' || arg === '-h') {
      args.help = true;
    } else {
      throw new TesterError(`Unknown argument: ${arg}`);
    }
  }
  return args;
}

function usage(challenge) {
  return `Usage:
  node verify.mjs --target <repository> --expect absent|present --db-url <postgres-url> [--report-dir <dir>]

Challenge: ${challenge.id} - ${challenge.title}
Exit codes: 0 expectation verified, 1 expectation not met, 2 inconclusive, 3 misuse.
`;
}

async function getFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

function withTimeout(promise, timeoutMs, label) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new SetupError(`Timed out after ${timeoutMs}ms: ${label}`)), timeoutMs);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

class ManagedServer {
  constructor({ target, env, logPath }) {
    this.target = target;
    this.env = env;
    this.logPath = logPath;
    this.child = null;
    this.port = null;
  }

  async start() {
    this.port = await getFreePort();
    const fd = fs.openSync(this.logPath, 'a');
    this.child = spawn(process.execPath, ['--import', 'tsx', 'server.ts'], {
      cwd: this.target,
      env: { ...process.env, ...this.env, PORT: String(this.port) },
      stdio: ['ignore', fd, fd],
    });
    fs.closeSync(fd);
    this.child.on('error', () => {});
    const deadline = Date.now() + SERVER_START_TIMEOUT_MS;
    while (Date.now() < deadline) {
      if (this.child.exitCode !== null) {
        throw new SetupError(`Target server exited with code ${this.child.exitCode}; see ${this.logPath}`);
      }
      try {
        const response = await fetch(`http://127.0.0.1:${this.port}/health`, { signal: AbortSignal.timeout(1500) });
        if (response.ok) return this.port;
      } catch {
        // not up yet
      }
      await sleep(300);
    }
    throw new SetupError(`Target server did not become healthy on port ${this.port}; see ${this.logPath}`);
  }

  async stop() {
    if (!this.child || this.child.exitCode !== null) return;
    const exited = new Promise((resolve) => this.child.once('exit', resolve));
    this.child.kill('SIGTERM');
    const timer = setTimeout(() => this.child.kill('SIGKILL'), 5000);
    await exited;
    clearTimeout(timer);
  }
}

function sanitizeSuffix(value) {
  return String(value).replace(/[^a-z0-9_]/gi, '_').toLowerCase().slice(0, 40);
}

export async function runVerifier({ challenge, createChecks, argv }) {
  const startedAt = new Date().toISOString();
  const args = parseArgs(argv);
  if (args.help) {
    process.stdout.write(usage(challenge));
    return 0;
  }
  if (!args.target || !args.expect || !args['db-url']) {
    process.stderr.write(usage(challenge));
    return 3;
  }
  if (!['absent', 'present'].includes(args.expect)) {
    process.stderr.write(`--expect must be absent or present\n${usage(challenge)}`);
    return 3;
  }

  const target = path.resolve(args.target);
  const reportDir = path.resolve(args.reportDir ?? 'reports');
  await fsp.mkdir(reportDir, { recursive: true });

  const label = `${args.expect}-${stamp()}`;
  const serverLog = path.join(reportDir, `server-${label}.log`);
  const reportPath = path.join(reportDir, `${label}.json`);
  const latestPath = path.join(reportDir, `latest-${args.expect}.json`);

  const checks = [];
  const limitations = [...(challenge.limitations ?? [])];
  let server = null;
  let sql = null;
  let schemaName = null;
  let orgName = null;
  let targetRevision = null;
  let databaseName = null;
  let cleanupDone = false;

  const finish = async (status, exitCode, fatal) => {
    const finishedAt = new Date().toISOString();
    const summary = {};
    for (const check of checks) {
      const bucket = summary[check.category] ?? { passed: 0, total: 0 };
      bucket.total += 1;
      if (check.passed) bucket.passed += 1;
      summary[check.category] = bucket;
    }
    const report = {
      schemaVersion: 'ctf-verifier-v1',
      verifierVersion: VERSION,
      challengeId: challenge.id,
      challengeTitle: challenge.title,
      mode: args.expect,
      status,
      exitCode,
      target,
      targetRevision,
      database: { disposable: true, name: databaseName },
      startedAt,
      finishedAt,
      runtime: { node: process.version, platform: process.platform },
      checks,
      summary,
      fatal: fatal ? String(fatal) : null,
      limitations,
    };
    if (!cleanupDone) {
      cleanupDone = true;
      try {
        if (server) await server.stop();
      } catch {
        // server may already be gone
      }
      if (sql) {
        try {
          if (schemaName && /^[a-z0-9_]+$/.test(schemaName)) {
            await sql.unsafe(`DROP SCHEMA IF EXISTS ${schemaName} CASCADE`);
          }
          await sql.unsafe('DROP TABLE IF EXISTS public.organizations CASCADE');
        } catch {
          // best effort on a disposable database
        }
        try {
          await sql.end({ timeout: 5 });
        } catch {
          // connection may already be closed
        }
      }
    }

    try {
      await fsp.writeFile(reportPath, JSON.stringify(report, null, 2) + '\n');
      await fsp.writeFile(latestPath, JSON.stringify(report, null, 2) + '\n');
    } catch (error) {
      process.stderr.write(`Could not write report: ${error.message}\n`);
    }

    const lines = [
      '',
      `${args.expect === 'absent' ? 'BASELINE VERIFICATION' : 'UPDATED VERIFICATION'}: ${status}`,
      `Challenge: ${challenge.id} - ${challenge.title}`,
      `Target: ${target}${targetRevision ? ` (${targetRevision.slice(0, 12)})` : ''}`,
    ];
    for (const [category, counts] of Object.entries(summary)) {
      lines.push(`  ${category}: ${counts.passed}/${counts.total} passed`);
    }
    if (fatal) lines.push(`  fatal: ${fatal}`);
    lines.push(`Report: ${reportPath}`, '');
    process.stdout.write(lines.join('\n'));
    return exitCode;
  };

  try {
    const pkgPath = path.join(target, 'package.json');
    if (!fs.existsSync(pkgPath)) throw new TesterError(`Target has no package.json: ${target}`);
    if (!fs.existsSync(path.join(target, 'server.ts'))) throw new TesterError(`Target has no server.ts: ${target}`);
    if (!fs.existsSync(path.join(target, 'node_modules'))) throw new TesterError(`Target has no node_modules; run npm ci first: ${target}`);

    const dbUrl = new URL(args['db-url']);
    databaseName = decodeURIComponent(dbUrl.pathname.replace(/^\//, ''));
    if (!/^ctf_verify/.test(databaseName) && !args.allowNonDisposableDb) {
      throw new TesterError(`Database name '${databaseName}' is not disposable. It must start with 'ctf_verify' or pass --allow-non-disposable-db.`);
    }

    const requireFromTarget = createRequire(pkgPath);
    const postgres = requireFromTarget('postgres');
    const bcrypt = requireFromTarget('bcrypt');

    const git = (await import('node:child_process')).execFileSync;
    try {
      targetRevision = git('git', ['-C', target, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
    } catch {
      targetRevision = null;
      limitations.push('Target is not a git repository; revision is a filesystem snapshot only.');
    }

    sql = postgres(args['db-url'], { max: 3, idle_timeout: 10, connect_timeout: 10, onnotice: () => {} });
    await sql`SELECT 1`;

    await sql.unsafe(`CREATE TABLE IF NOT EXISTS public.organizations (
      id TEXT,
      org_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      name VARCHAR(120) UNIQUE NOT NULL,
      schema_name VARCHAR(80) UNIQUE NOT NULL,
      admin_name VARCHAR(100) NOT NULL,
      admin_email VARCHAR(150) UNIQUE NOT NULL,
      admin_password_hash TEXT NOT NULL,
      phone VARCHAR(30), city VARCHAR(80), country VARCHAR(80),
      attendance_threshold INT DEFAULT 75,
      grace_period_minutes INT DEFAULT 15,
      enable_whatsapp BOOLEAN DEFAULT true,
      created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
    )`);

    const jwtSecret = crypto.randomBytes(32).toString('hex');
    server = new ManagedServer({
      target,
      logPath: serverLog,
      env: {
        DATABASE_URL: args['db-url'],
        JWT_SECRET: jwtSecret,
        DEVICE_SHARED_SECRET: crypto.randomBytes(16).toString('hex'),
        NODE_ENV: 'test',
      },
    });
    const port = await server.start();
    const baseUrl = `http://127.0.0.1:${port}`;

    const request = async (pathname, options = {}) => {
      const headers = { ...(options.headers ?? {}) };
      if (options.token) headers.Authorization = `Bearer ${options.token}`;
      let body;
      if (options.body !== undefined) {
        headers['Content-Type'] = 'application/json';
        body = JSON.stringify(options.body);
      }
      const response = await fetch(`${baseUrl}${pathname}`, {
        method: options.method ?? 'GET',
        headers,
        body,
        signal: AbortSignal.timeout(options.timeoutMs ?? 20_000),
      });
      const buffer = Buffer.from(await response.arrayBuffer());
      const text = buffer.toString('utf8');
      let json = null;
      try {
        json = JSON.parse(text);
      } catch {
        json = null;
      }
      return { status: response.status, headers: response.headers, buffer, text, json };
    };

    const suffix = `${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    orgName = `CTF Verify ${suffix}`;
    const adminEmail = `ctf_admin_${suffix}@example.test`;
    const adminPassword = 'VerifyPass123!';
    const registration = await request('/api/org/newOrgRegistration', {
      method: 'POST',
      body: {
        orgName,
        adminName: 'CTF Admin',
        adminEmail,
        adminPwd: adminPassword,
        attendanceThreshold: 75,
        gracePeriod: 15,
        enableWhatsApp: false,
      },
    });
    if (registration.status !== 201) {
      throw new SetupError(`Tenant registration failed (${registration.status}): ${registration.text.slice(0, 300)}`);
    }
    schemaName = registration.json?.data?.schemaName;
    if (!schemaName || !/^org_[a-z0-9_]+$/.test(schemaName)) {
      throw new SetupError(`Tenant registration returned an unexpected schema: ${String(schemaName)}`);
    }

    const login = async (role, id, pwd) => {
      const response = await request(`/api/auth/login-${role}`, { method: 'POST', body: { id, pwd, orgName } });
      if (response.status !== 200 || !response.json?.token) {
        throw new SetupError(`${role} login failed (${response.status}): ${response.text.slice(0, 200)}`);
      }
      return response.json.token;
    };

    const adminToken = await login('admin', adminEmail, adminPassword);

    // The first authenticated request is what triggers the tenant's idempotent
    // drift migrations (leave table, audit ledger, ...). Warm the schema before
    // any check seeds data that depends on those tables.
    const warmUp = await request('/api/admin/dashboard-stats', { token: adminToken });
    if (warmUp.status !== 200) {
      throw new SetupError(`Tenant warm-up request failed (${warmUp.status}): ${warmUp.text.slice(0, 300)}`);
    }

    const sqlIn = async (query, params = []) => sql.unsafe(query, params);

    const createStudent = async ({ name, rollNo, email, department = 'Computer Science', password = 'StudentPass123!' }) => {
      const hash = await bcrypt.hash(password, 10);
      const rows = await sqlIn(
        `INSERT INTO ${schemaName}.students (name, roll_no, email, student_password_hash, department)
         VALUES ($1, $2, $3, $4, $5) RETURNING student_id AS id`,
        [name, rollNo, email, hash, department]
      );
      return { studentId: rows[0].id, email, password };
    };

    const createFaculty = async ({ name, email, department = 'Computer Science', password = 'FacultyPass123!' }) => {
      const hash = await bcrypt.hash(password, 10);
      const rows = await sqlIn(
        `INSERT INTO ${schemaName}.faculty (name, email, faculty_password_hash, department)
         VALUES ($1, $2, $3, $4) RETURNING faculty_id AS id`,
        [name, email, hash, department]
      );
      return { facultyId: rows[0].id, email, password };
    };

    const createTerminal = async ({ terminalId, status = 'ONLINE', lastHeartbeat = null, createdAt = '2025-01-01T00:00:00Z' }) => {
      await sqlIn(`DELETE FROM ${schemaName}.terminals WHERE terminal_id = $1`, [terminalId]);
      if (lastHeartbeat === null) {
        await sqlIn(
          `INSERT INTO ${schemaName}.terminals (terminal_id, status, last_heartbeat, created_at)
           VALUES ($1, $2, NULL, $3::timestamptz)`,
          [terminalId, status, createdAt]
        );
      } else {
        await sqlIn(
          `INSERT INTO ${schemaName}.terminals (terminal_id, status, last_heartbeat, created_at)
           VALUES ($1, $2, $3::timestamptz, $4::timestamptz)`,
          [terminalId, status, lastHeartbeat, createdAt]
        );
      }
      return { terminalId };
    };

    const createLeave = async ({ studentId, leaveType = 'MEDICAL', fromDate, toDate, reason = 'Medical rest', status = 'PENDING' }) => {
      const rows = await sqlIn(
        `INSERT INTO ${schemaName}.leave_applications (student_id, leave_type, from_date, to_date, reason, status)
         VALUES ($1, $2, $3::date, $4::date, $5, $6) RETURNING leave_id AS id`,
        [studentId, leaveType, fromDate, toDate, reason, status]
      );
      return { leaveId: rows[0].id };
    };

    const context = {
      challenge,
      target,
      schemaName,
      orgName,
      adminEmail,
      adminPassword,
      adminToken,
      api: request,
      sql: sqlIn,
      login,
      createStudent,
      createFaculty,
      createTerminal,
      createLeave,
      uniqueSuffix: () => `${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
      SetupError,
      TesterError,
      requireFromTarget,
      assert: (condition, message) => {
        if (!condition) throw new Error(message);
      },
    };

    const definitions = await createChecks(context);
    for (const definition of definitions) {
      const checkStarted = Date.now();
      const record = {
        id: definition.id,
        category: definition.category,
        name: definition.name,
        criteria: definition.criteria ?? [],
        mandatory: definition.mandatory !== false,
        passed: false,
        expected: definition.expected ?? '',
        actual: '',
        detail: '',
        classification: 'assertion',
        durationMs: 0,
      };
      try {
        const outcome = await withTimeout(
          Promise.resolve().then(() => definition.run(context)),
          Math.min(definition.timeoutMs ?? 30_000, MAX_CHECK_TIMEOUT_MS),
          `${definition.id} ${definition.name}`
        );
        record.passed = Boolean(outcome?.passed);
        record.expected = outcome?.expected ?? record.expected;
        record.actual = outcome?.actual ?? '';
        record.detail = outcome?.detail ?? '';
        record.classification = outcome?.classification ?? (record.passed ? 'assertion' : 'feature_absent');
      } catch (error) {
        record.passed = false;
        record.actual = error instanceof SetupError ? `setup error: ${error.message}` : `error: ${error.message}`;
        record.classification = error instanceof SetupError ? 'setup_error' : 'assertion';
      }
      record.durationMs = Date.now() - checkStarted;
      checks.push(record);
    }

    const acceptance = checks.filter((check) => check.category === 'acceptance' && check.mandatory);
    const regressions = checks.filter((check) => check.category === 'regression' && check.mandatory);
    const mandatoryOthers = checks.filter((check) => ['security', 'edge'].includes(check.category) && check.mandatory);

    if (args.expect === 'present') {
      const failing = checks.filter((check) => check.mandatory && !check.passed);
      if (failing.length === 0) return await finish('UPDATED_FEATURE_VERIFIED', 0);
      const allAcceptanceFailed = acceptance.length > 0 && acceptance.every((check) => !check.passed);
      const allAbsent = allAcceptanceFailed && acceptance.every((check) => check.classification === 'feature_absent');
      if (allAbsent && mandatoryOthers.every((check) => check.passed) && regressions.every((check) => check.passed)) {
        return await finish('FEATURE_NOT_PRESENT', 1);
      }
      return await finish('UPDATED_FEATURE_FAILED', 1);
    }

    if (regressions.some((check) => !check.passed) || acceptance.some((check) => check.classification === 'setup_error')) {
      return await finish('INCONCLUSIVE', 2, 'regression failure or setup error during baseline run');
    }
    const acceptancePassed = acceptance.filter((check) => check.passed).length;
    if (acceptance.length === 0) return await finish('INCONCLUSIVE', 2, 'challenge defined no acceptance checks');
    if (acceptancePassed === acceptance.length) return await finish('BASELINE_ALREADY_SATISFIES', 1);
    if (acceptancePassed > 0) return await finish('BASELINE_PARTIAL', 1);
    return await finish('BASELINE_CONFIRMED_ABSENT', 0);
  } catch (error) {
    if (error instanceof TesterError) {
      return await finish('TESTER_ERROR', 3, error.message);
    }
    return await finish('INCONCLUSIVE', 2, error.message);
  }
}
