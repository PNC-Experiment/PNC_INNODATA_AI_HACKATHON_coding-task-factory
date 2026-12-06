import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import { EXIT, UsageError, ValidationError } from '../core/errors.ts';
import { createLogger } from '../utils/logger.ts';
import { ensureDir, exists, listDir, readJsonFile, writeJson, writeText } from '../utils/fs.ts';
import { resolveRepositoryRoot, readGitState } from '../repository/discover.ts';
import { buildInventory } from '../repository/inventory.ts';
import { fingerprintRepository } from '../repository/inventory.ts';
import { buildKnowledge } from '../intelligence/extract.ts';
import { generateChallenges } from '../task-generation/generate.ts';
import { validateChallenge } from '../challenge-validation/pipeline.ts';
import { repeatChallenge } from '../repeatability/repeat.ts';
import { compareChallenges, writeDistinctnessReport } from '../distinctness/compare.ts';
import { detectSandbox, runInSandbox } from '../sandbox/index.ts';
import { resolveProvider } from '../providers/index.ts';
import { buildFactoryGatesReport } from '../reporting/gates.ts';
import { runCommand } from '../utils/process.ts';

export interface CliIo {
  cwd: string;
  stdout: (text: string) => void;
  stderr: (text: string) => void;
}

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(HERE, '..', '..');

const USAGE = `ctf - Coding Task Factory

Usage:
  ctf inspect --repo <path> [--out <dir>] [--with-files] [--json]
  ctf generate --repo <path> --count <n> [--out <dir>] [--ai-review] [--json]
  ctf validate --challenge <dir> --repo <path> --db-url <url> [--unsafe-local] [--no-mutation] [--json]
  ctf repeat --challenge <dir> --repo <path> --db-url <url> --runs <n> [--unsafe-local] [--json]
  ctf compare --batch <dir> [--out <dir>] [--json]
  ctf evaluate --challenge <dir> --candidate <path> --db-url <url> [--unsafe-local] [--report-dir <dir>] [--json]
  ctf report --run <dir>
  ctf gates [--out <dir>]
  ctf selftest
  ctf --help

Exit codes: 0 success, 1 expectation failed, 2 usage/configuration, 3 inconclusive.
`;

interface ParsedArgs {
  command: string;
  flags: Record<string, string | boolean>;
}

function parseArgs(argv: string[]): ParsedArgs {
  if (argv.length === 0 || argv[0] === '--help' || argv[0] === '-h' || argv[0] === 'help') {
    return { command: 'help', flags: {} };
  }
  const command = argv[0];
  const flags: Record<string, string | boolean> = {};
  for (let index = 1; index < argv.length; index += 1) {
    const arg = argv[index];
    if (!arg.startsWith('--')) throw new UsageError(`Unexpected argument: ${arg}`);
    const key = arg.slice(2);
    const next = argv[index + 1];
    if (next !== undefined && !next.startsWith('--')) {
      flags[key] = next;
      index += 1;
    } else {
      flags[key] = true;
    }
  }
  return { command, flags };
}

function requireFlag(parsed: ParsedArgs, key: string): string {
  const value = parsed.flags[key];
  if (typeof value !== 'string' || value.length === 0) throw new UsageError(`--${key} is required`);
  return value;
}

const stamp = (): string => new Date().toISOString().replace(/[:.]/g, '-');

function bundleTaskId(bundleDir: string): string {
  return path.basename(path.resolve(bundleDir));
}

function readLatestValidation(bundleDir: string): any | null {
  const file = path.join(bundleDir, 'validation', 'final-validation-report.json');
  return exists(file) ? readJsonFile(file) : null;
}

export async function main(argv: string[], io: CliIo): Promise<number> {
  const logger = createLogger({ stdout: io.stdout, stderr: io.stderr });
  let parsed: ParsedArgs;
  try {
    parsed = parseArgs(argv);
  } catch (error: any) {
    io.stderr(`error: ${error.message}\n${USAGE}`);
    return EXIT.USAGE;
  }

  const jsonOutput = Boolean(parsed.flags.json);
  const print = (value: unknown): void => {
    if (jsonOutput) io.stdout(JSON.stringify(value, null, 2) + '\n');
    else if (typeof value === 'string') io.stdout(value + '\n');
    else io.stdout(JSON.stringify(value, null, 2) + '\n');
  };

  try {
    switch (parsed.command) {
      case 'help': {
        io.stdout(USAGE);
        return EXIT.SUCCESS;
      }
      case 'inspect': {
        const repoPath = requireFlag(parsed, 'repo');
        const root = resolveRepositoryRoot(repoPath, io.cwd);
        const git = await readGitState(root);
        const inventory = buildInventory(root);
        const fingerprint = fingerprintRepository(inventory);
        const knowledge = buildKnowledge(inventory);
        const outDir = typeof parsed.flags.out === 'string' ? path.resolve(io.cwd, parsed.flags.out) : path.join(PROJECT_ROOT, 'reports');
        ensureDir(outDir);
        const payload = {
          generatedAt: new Date().toISOString(),
          generator: 'coding-task-factory v1.0.0',
          repository: {
            root,
            name: inventory.name,
            git,
            snapshot: fingerprint,
            totalFiles: inventory.totalFiles,
            totalBytes: inventory.totalBytes,
            languages: inventory.languages,
            frameworks: inventory.frameworks,
            entryPoints: inventory.entryPoints,
            testFiles: inventory.testFiles,
            buildSystem: inventory.buildSystem,
            commands: inventory.commands,
            hasNodeModules: inventory.hasNodeModules,
            hasLockfile: inventory.hasLockfile,
            sensitiveFiles: inventory.sensitiveFiles,
            files: parsed.flags['with-files']
              ? inventory.files.map((file) => ({ path: file.relativePath, bytes: file.size, binary: file.isBinary }))
              : undefined,
          },
          knowledge: {
            modules: knowledge.modules,
            routes: knowledge.routes,
            tables: knowledge.tables,
            symbolCount: knowledge.symbols.length,
            riskFlags: knowledge.riskFlags,
          },
        };
        const file = path.join(outDir, `inspect-${inventory.name.replace(/[^a-z0-9_-]/gi, '_')}-${stamp()}.json`);
        writeJson(file, payload);
        writeJson(path.join(outDir, 'inspect-latest.json'), payload);
        if (jsonOutput) {
          print(payload);
        } else {
          logger.info(`Repository: ${inventory.name} (${inventory.totalFiles} files, ${inventory.languages[0]?.language ?? 'unknown'})`);
          logger.info(`Git: ${git.isGit ? `${git.revision} on ${git.branch}${git.dirty ? ' (dirty)' : ''}` : 'not a git repository'}`);
          logger.info(`Snapshot: ${fingerprint.hash} (${fingerprint.fileCount} files hashed)`);
          logger.info(`Frameworks: ${inventory.frameworks.join(', ') || 'none detected'}`);
          logger.info(`Routes: ${knowledge.routes.length}; tables: ${knowledge.tables.length}; symbols: ${knowledge.symbols.length}`);
          logger.info(`Sensitive files (values never read): ${inventory.sensitiveFiles.map((entry) => entry.path).join(', ') || 'none'}`);
          logger.info(`Report: ${file}`);
        }
        return EXIT.SUCCESS;
      }
      case 'generate': {
        const repoPath = requireFlag(parsed, 'repo');
        const count = Number(requireFlag(parsed, 'count'));
        if (!Number.isInteger(count) || count < 1) throw new UsageError('--count must be a positive integer');
        const root = resolveRepositoryRoot(repoPath, io.cwd);
        const git = await readGitState(root);
        const inventory = buildInventory(root);
        const fingerprint = fingerprintRepository(inventory);
        const knowledge = buildKnowledge(inventory);
        const outRoot = typeof parsed.flags.out === 'string' ? path.resolve(io.cwd, parsed.flags.out) : path.join(PROJECT_ROOT, 'generated_challenges');
        ensureDir(outRoot);

        const fixtureDir = path.join(PROJECT_ROOT, 'tests', 'fixtures', 'llm');
        const provider = parsed.flags['ai-review'] ? resolveProvider(process.env, fixtureDir) : null;
        if (parsed.flags['ai-review'] && !provider) {
          logger.warn('--ai-review requested but no LLM provider is configured (LLM_BASE_URL/LLM_API_KEY/LLM_MODEL or LLM_PROVIDER=fixture); continuing without AI review.');
        }

        const outcome = await generateChallenges({
          repoRoot: root,
          seedRoot: path.join(PROJECT_ROOT, 'seeds'),
          templateRoot: path.join(PROJECT_ROOT, 'templates'),
          outRoot,
          count,
          inventory,
          knowledge,
          baselineRevision: git.revision,
          snapshotHash: fingerprint.hash,
          provider: provider
            ? { name: provider.name, model: provider.model, mode: 'llm-assisted' }
            : { name: 'deterministic-catalog', model: null, mode: 'deterministic-catalog' },
          reviewChallenge: provider
            ? async (loaded, challenge) => {
                const response = await provider.complete({
                  role: 'challenge-review',
                  system: 'You review generated coding challenges for clarity, groundedness and testability. Reply with JSON only.',
                  prompt: `Repository evidence: ${JSON.stringify(loaded.seed.evidence)}\n\nTask: ${challenge.description}\n\nAcceptance criteria: ${JSON.stringify(challenge.acceptanceCriteria)}\n\nReply {"decision":"accept"|"reject","rationale":"..."}.`,
                  json: true,
                  temperature: 0,
                });
                try {
                  const review = JSON.parse(response.text);
                  if (review.decision === 'accept' || review.decision === 'reject') {
                    return { decision: review.decision, rationale: String(review.rationale ?? ''), simulated: response.simulated };
                  }
                } catch {
                  // fall through
                }
                return { decision: 'accept', rationale: 'AI review response was not a valid decision; no objection recorded.', simulated: response.simulated };
              }
            : undefined,
        });

        print({
          generatedChallenges: outcome.generated,
          skippedSeeds: outcome.skipped,
          outputRoot: outRoot,
          provider: provider ? { name: provider.name, model: provider.model, simulated: provider.simulated } : { name: 'deterministic-catalog', model: null, simulated: false },
        });
        return outcome.generated.length > 0 ? EXIT.SUCCESS : EXIT.FAILURE;
      }
      case 'validate': {
        const challengeDir = path.resolve(io.cwd, requireFlag(parsed, 'challenge'));
        const repoPath = resolveRepositoryRoot(requireFlag(parsed, 'repo'), io.cwd);
        const dbUrl = requireFlag(parsed, 'db-url');
        const sandbox = await detectSandbox();
        const summary = await validateChallenge({
          bundleDir: challengeDir,
          repoPath,
          dbUrl,
          workRoot: typeof parsed.flags.work === 'string' ? path.resolve(io.cwd, parsed.flags.work) : path.join(PROJECT_ROOT, 'reports', 'work'),
          sandbox,
          allowLocal: Boolean(parsed.flags['unsafe-local']) || sandbox.backend === 'docker',
          includeMutation: !parsed.flags['no-mutation'],
        });
        print({
          taskId: summary.taskId,
          verdict: summary.verdict,
          reasons: summary.reasons,
          baseline: { status: summary.baseline.status, exitCode: summary.baseline.exitCode, summary: summary.baseline.summary },
          reference: { status: summary.reference.status, exitCode: summary.reference.exitCode, summary: summary.reference.summary },
          mutation: summary.mutation ? { status: summary.mutation.status, exitCode: summary.mutation.exitCode } : null,
          regression: summary.regression,
          testIntegrity: summary.testIntegrity,
          meaningfulChange: summary.meaningfulChange,
          patchPolicy: summary.patchPolicy,
          sandbox: { backend: sandbox.backend, isolationVerified: sandbox.isolationVerified },
        });
        return summary.verdict === 'VALIDATED' ? EXIT.SUCCESS : summary.verdict === 'FAILED' ? EXIT.FAILURE : EXIT.INCONCLUSIVE;
      }
      case 'repeat': {
        const challengeDir = path.resolve(io.cwd, requireFlag(parsed, 'challenge'));
        const repoPath = resolveRepositoryRoot(requireFlag(parsed, 'repo'), io.cwd);
        const dbUrl = requireFlag(parsed, 'db-url');
        const runs = Number(requireFlag(parsed, 'runs'));
        if (!Number.isInteger(runs) || runs < 2 || runs > 5) throw new UsageError('--runs must be an integer between 2 and 5');
        const sandbox = await detectSandbox();
        const outcome = await repeatChallenge({
          bundleDir: challengeDir,
          repoPath,
          dbUrl,
          workRoot: path.join(PROJECT_ROOT, 'reports', 'work'),
          sandbox,
          allowLocal: Boolean(parsed.flags['unsafe-local']) || sandbox.backend === 'docker',
          runs,
        });
        print({ taskId: outcome.taskId, consistent: outcome.consistent, notes: outcome.notes, runs: outcome.runs.map((run) => ({ run: run.run, absentStatus: run.absentStatus, presentStatus: run.presentStatus, durationMs: run.durationMs })) });
        return outcome.consistent ? EXIT.SUCCESS : EXIT.FAILURE;
      }
      case 'compare': {
        const batchDir = path.resolve(io.cwd, requireFlag(parsed, 'batch'));
        const outDir = typeof parsed.flags.out === 'string' ? path.resolve(io.cwd, parsed.flags.out) : path.join(PROJECT_ROOT, 'reports');
        ensureDir(outDir);
        const report = compareChallenges(batchDir);
        const files = writeDistinctnessReport(report, outDir);
        if (jsonOutput) print(report);
        else {
          logger.info(`Compared ${report.summary.tasks} challenges; verdict: ${report.summary.verdict}`);
          for (const pair of report.pairs) {
            logger.info(`${pair.a} vs ${pair.b}: files=${pair.fileJaccard} requirements=${pair.requirementSimilarity} tests=${pair.testSimilarity} patch=${pair.patchSimilarity}${pair.flagged ? '  <-- REVIEW' : ''}`);
          }
          logger.info(`Report: ${files.markdown}`);
        }
        return report.summary.verdict === 'DUPLICATE' ? EXIT.FAILURE : EXIT.SUCCESS;
      }
      case 'evaluate': {
        const challengeDir = path.resolve(io.cwd, requireFlag(parsed, 'challenge'));
        const candidate = resolveRepositoryRoot(requireFlag(parsed, 'candidate'), io.cwd);
        const dbUrl = requireFlag(parsed, 'db-url');
        const sandbox = await detectSandbox();
        const allowLocal = Boolean(parsed.flags['unsafe-local']) || sandbox.backend === 'docker';
        if (!allowLocal) throw new UsageError('Evaluating an untrusted candidate requires a real sandbox or explicit --unsafe-local.');
        const reportDir = typeof parsed.flags['report-dir'] === 'string'
          ? path.resolve(io.cwd, parsed.flags['report-dir'])
          : path.join(challengeDir, 'validation', `evaluation-${stamp()}`);
        ensureDir(reportDir);
        const result = await runInSandbox(
          process.execPath,
          [path.join(challengeDir, 'tester', 'verify.mjs'), '--target', candidate, '--expect', 'present', '--db-url', dbUrl, '--report-dir', reportDir],
          { cwd: challengeDir, timeoutMs: 300_000, allowLocal },
          sandbox
        );
        const reportFile = path.join(reportDir, 'latest-present.json');
        const report = exists(reportFile) ? readJsonFile<any>(reportFile) : null;
        const evaluation = {
          taskId: bundleTaskId(challengeDir),
          candidate,
          evaluatedAt: new Date().toISOString(),
          exitCode: result.code,
          status: report?.status ?? 'NO_REPORT',
          summary: report?.summary ?? {},
          failedChecks: (report?.checks ?? []).filter((check: any) => !check.passed).map((check: any) => ({ id: check.id, name: check.name, actual: check.actual })),
          limitations: ['The candidate is evaluated by the challenge-specific tester only; no human review is implied.'],
        };
        writeJson(path.join(reportDir, 'evaluation-report.json'), evaluation);
        print(evaluation);
        return result.code === 0 ? EXIT.SUCCESS : result.code === 1 ? EXIT.FAILURE : EXIT.INCONCLUSIVE;
      }
      case 'report': {
        const runDir = path.resolve(io.cwd, requireFlag(parsed, 'run'));
        const validation = readLatestValidation(runDir);
        const repeatability = exists(path.join(runDir, 'validation', 'repeatability-report.json'))
          ? readJsonFile<any>(path.join(runDir, 'validation', 'repeatability-report.json'))
          : null;
        print({ runDir, validation, repeatability });
        return validation ? EXIT.SUCCESS : EXIT.FAILURE;
      }
      case 'gates': {
        const outDir = typeof parsed.flags.out === 'string' ? path.resolve(io.cwd, parsed.flags.out) : PROJECT_ROOT;
        const report = buildFactoryGatesReport({
          projectRoot: PROJECT_ROOT,
          batchDir: path.join(PROJECT_ROOT, 'generated_challenges'),
        });
        ensureDir(outDir);
        const mdFile = path.join(outDir, 'FACTORY_GATES_REPORT.md');
        const jsonFile = path.join(outDir, 'FACTORY_GATES_REPORT.json');
        writeText(mdFile, report.markdown);
        writeJson(jsonFile, report);
        print({ summary: report.summary, gates: report.gates.map((gate) => ({ id: gate.id, status: gate.status })) });
        return report.gates.every((gate) => gate.status !== 'MISSING') ? EXIT.SUCCESS : EXIT.FAILURE;
      }
      case 'selftest': {
        const testFiles = ['tests/unit', 'tests/integration', 'tests/security'].flatMap((directory) => {
          const absolute = path.join(PROJECT_ROOT, directory);
          return fs.existsSync(absolute)
            ? fs.readdirSync(absolute).filter((entry) => entry.endsWith('.test.ts')).map((entry) => path.join(directory, entry))
            : [];
        });
        if (testFiles.length === 0) throw new ValidationError('No factory tests found');
        // Test files share one disposable database in the gated integration runs, so
        // they must not execute concurrently.
        const result = await runCommand(process.execPath, ['--test', '--test-concurrency=1', ...testFiles], {
          cwd: PROJECT_ROOT,
          timeoutMs: 900_000,
        });
        io.stdout(result.stdout);
        io.stderr(result.stderr);
        return result.code === 0 ? EXIT.SUCCESS : EXIT.FAILURE;
      }
      default:
        throw new UsageError(`Unknown command: ${parsed.command}`);
    }
  } catch (error: any) {
    if (error instanceof UsageError) {
      io.stderr(`error: ${error.message}\n\n${USAGE}`);
      return EXIT.USAGE;
    }
    if (error instanceof ValidationError) {
      io.stderr(`error: ${error.message}`);
      return EXIT.FAILURE;
    }
    io.stderr(`error: ${error?.stack ?? error?.message ?? String(error)}\n`);
    const code = typeof error?.exitCode === 'number' ? error.exitCode : EXIT.INCONCLUSIVE;
    return code;
  }
}
