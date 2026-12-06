import fs from 'node:fs';
import path from 'node:path';
import { copyTree, ensureDir, exists, readJsonFile, readText, removeTree, writeJson, writeText } from '../utils/fs.ts';
import { runCommand } from '../utils/process.ts';
import { runInSandbox, type SandboxInfo } from '../sandbox/index.ts';
import { applyPatch, validatePatchPolicy, extractPatchPaths } from '../reference-solution/patch.ts';
import { sha256File } from '../utils/hash.ts';
import { validateChallenge as validateChallengeSchema } from '../task-generation/schema.ts';
import type { Challenge } from '../core/challenge-types.ts';
import { refreshBundleManifest } from './bundle.ts';

export interface TesterRun {
  mode: 'absent' | 'present';
  exitCode: number | null;
  status: string;
  summary: Record<string, { passed: number; total: number }>;
  reportPath: string | null;
  timedOut: boolean;
  durationMs: number;
  stdoutTail: string;
}

export interface ValidationSummary {
  taskId: string;
  verdict: 'VALIDATED' | 'FAILED' | 'INCONCLUSIVE';
  reasons: string[];
  baseline: TesterRun;
  reference: TesterRun;
  mutation: TesterRun | null;
  regression: { passed: boolean; detail: string };
  testIntegrity: { passed: boolean; detail: string };
  meaningfulChange: { passed: boolean; detail: string };
  patchPolicy: { passed: boolean; detail: string };
  reports: Record<string, string>;
}

export interface ValidateOptions {
  bundleDir: string;
  repoPath: string;
  dbUrl: string;
  workRoot: string;
  sandbox: SandboxInfo;
  allowLocal: boolean;
  includeMutation?: boolean;
}

interface Bundle {
  dir: string;
  challenge: Challenge;
  seed: any;
  testerPath: string;
  patchPath: string;
  testManifestPath: string;
}

export function loadBundle(bundleDir: string): Bundle {
  const challengePath = path.join(bundleDir, 'challenge', 'task.json');
  if (!exists(challengePath)) throw new Error(`Not a challenge bundle (missing challenge/task.json): ${bundleDir}`);
  const challenge = readJsonFile<Challenge>(challengePath);
  const issues = validateChallengeSchema(challenge);
  if (issues.length > 0) throw new Error(`Invalid task.json: ${issues.map((issue) => `${issue.path}: ${issue.message}`).join('; ')}`);
  return {
    dir: path.resolve(bundleDir),
    challenge,
    seed: readJsonFile(path.join(bundleDir, 'provenance', 'seed.json')),
    testerPath: path.join(bundleDir, 'tester', 'verify.mjs'),
    patchPath: path.join(bundleDir, 'reference', 'solution.patch'),
    testManifestPath: path.join(bundleDir, 'tests', 'test-manifest.json'),
  };
}

function linkNodeModules(targetDir: string, depsSource: string | null): void {
  if (!depsSource || !exists(depsSource)) return;
  const link = path.join(targetDir, 'node_modules');
  if (!exists(link)) fs.symlinkSync(path.resolve(depsSource), link, 'dir');
}

/** Materialise an exact baseline snapshot without touching the user's working tree. */
export async function createSnapshot(options: {
  repoPath: string;
  revision: string | null;
  destination: string;
  depsSource: string | null;
}): Promise<{ kind: 'git-archive' | 'copy' }> {
  const { repoPath, revision, destination, depsSource } = options;
  await removeTree(destination);
  ensureDir(destination);
  if (revision) {
    const tarPath = `${destination}.tar`;
    const archive = await runCommand('git', ['-C', repoPath, 'archive', '--format=tar', '-o', tarPath, revision], { timeoutMs: 120_000 });
    if (archive.code === 0) {
      const extract = await runCommand('tar', ['-xf', tarPath, '-C', destination], { timeoutMs: 120_000 });
      await removeTree(tarPath);
      if (extract.code === 0) {
        linkNodeModules(destination, depsSource);
        return { kind: 'git-archive' };
      }
    } else {
      await removeTree(tarPath);
    }
  }
  await copyTree(repoPath, destination);
  linkNodeModules(destination, depsSource);
  return { kind: 'copy' };
}

async function runTester(options: {
  bundleDir: string;
  target: string;
  mode: 'absent' | 'present';
  dbUrl: string;
  reportDir: string;
  sandbox: SandboxInfo;
  allowLocal: boolean;
}): Promise<TesterRun> {
  const { bundleDir, target, mode, dbUrl, reportDir, sandbox, allowLocal } = options;
  ensureDir(reportDir);
  const tester = path.join(bundleDir, 'tester', 'verify.mjs');
  const startedAt = Date.now();
  const result = await runInSandbox(
    process.execPath,
    [tester, '--target', target, '--expect', mode, '--db-url', dbUrl, '--report-dir', reportDir],
    { cwd: bundleDir, timeoutMs: 300_000, allowLocal },
    sandbox
  );
  const reportPath = path.join(reportDir, `latest-${mode}.json`);
  let status = 'NO_REPORT';
  let summary: Record<string, { passed: number; total: number }> = {};
  if (exists(reportPath)) {
    try {
      const report = readJsonFile<any>(reportPath);
      status = report.status;
      summary = report.summary ?? {};
    } catch {
      status = 'UNREADABLE_REPORT';
    }
  }
  return {
    mode,
    exitCode: result.code,
    status,
    summary,
    reportPath: exists(reportPath) ? reportPath : null,
    timedOut: result.timedOut,
    durationMs: Date.now() - startedAt,
    stdoutTail: (result.stdout + '\n' + result.stderr).trim().split('\n').slice(-4).join('\n'),
  };
}

function recheckIntegrity(bundle: Bundle): { passed: boolean; detail: string } {
  const expected = bundle.challenge.tests.testHashes ?? {};
  const mismatches: string[] = [];
  for (const [relative, hash] of Object.entries(expected)) {
    const absolute = path.join(bundle.dir, relative);
    if (!exists(absolute)) {
      mismatches.push(`missing ${relative}`);
      continue;
    }
    const actual = sha256File(absolute);
    if (actual !== hash) mismatches.push(`hash drift ${relative}`);
  }
  const manifest = readJsonFile<any>(bundle.testManifestPath);
  const checksHash = sha256File(path.join(bundle.dir, 'tester', 'checks.mjs'));
  if (manifest.integrity?.checksHash && manifest.integrity.checksHash !== checksHash) {
    mismatches.push('checks.mjs differs from the test manifest integrity hash');
  }
  return {
    passed: mismatches.length === 0,
    detail: mismatches.length === 0 ? `verified ${Object.keys(expected).length} tester file hashes` : mismatches.join('; '),
  };
}

function applyMutation(mutationDir: string, mutation: { file: string; find: string; replace: string }): { applied: boolean; detail: string } {
  const target = path.join(mutationDir, mutation.file);
  if (!exists(target)) return { applied: false, detail: `mutation target missing: ${mutation.file}` };
  const content = readText(target);
  const occurrences = content.split(mutation.find).length - 1;
  if (occurrences !== 1) return { applied: false, detail: `mutation anchor found ${occurrences} times in ${mutation.file}` };
  fs.writeFileSync(target, content.replace(mutation.find, mutation.replace), 'utf8');
  return { applied: true, detail: `mutated ${mutation.file}` };
}

/**
 * Execute the ten-step challenge validation pipeline:
 * baseline -> task tests on baseline -> meaningful failure -> reference patch
 * on an isolated copy -> task tests on reference -> acceptance -> regression ->
 * test integrity -> meaningful change -> evidence.
 * A mutation run additionally proves the tester detects a broken solution.
 */
export async function validateChallenge(options: ValidateOptions): Promise<ValidationSummary> {
  const bundle = loadBundle(options.bundleDir);
  const challenge = bundle.challenge;
  const reasons: string[] = [];
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const runRoot = path.join(options.workRoot, `${challenge.taskId}-${stamp}`);
  const reportsDir = path.join(bundle.dir, 'validation');
  ensureDir(runRoot);
  ensureDir(reportsDir);

  const reports: Record<string, string> = {};
  const depsSource = exists(path.join(options.repoPath, 'node_modules'))
    ? path.join(options.repoPath, 'node_modules')
    : null;

  const policy = validatePatchPolicy(readText(bundle.patchPath), {
    allowedPaths: bundle.seed.scope.allowedPaths,
    protectedPaths: bundle.seed.scope.protectedPaths,
  });
  const integrityBefore = recheckIntegrity(bundle);

  let baseline: TesterRun = {
    mode: 'absent', exitCode: null, status: 'NOT_RUN', summary: {}, reportPath: null, timedOut: false, durationMs: 0, stdoutTail: '',
  };
  let reference: TesterRun = {
    mode: 'present', exitCode: null, status: 'NOT_RUN', summary: {}, reportPath: null, timedOut: false, durationMs: 0, stdoutTail: '',
  };
  let mutation: TesterRun | null = null;

  const snapshotDir = path.join(runRoot, 'baseline');
  const referenceDir = path.join(runRoot, 'reference');
  const mutationDir = path.join(runRoot, 'mutation');

  try {
    if (!policy.valid) {
      reasons.push(`patch policy failed: ${policy.violations.join('; ')}`);
    }
    if (!integrityBefore.passed) {
      reasons.push(`test integrity failed before execution: ${integrityBefore.detail}`);
    }

    // Step 1 - clean baseline snapshot.
    await createSnapshot({
      repoPath: options.repoPath,
      revision: challenge.repository.baselineRevision,
      destination: snapshotDir,
      depsSource,
    });

    // Steps 2-3 - task tests on the baseline; failure must be meaningful.
    baseline = await runTester({
      bundleDir: bundle.dir,
      target: snapshotDir,
      mode: 'absent',
      dbUrl: options.dbUrl,
      reportDir: path.join(reportsDir, 'runs', `absent-${stamp}`),
      sandbox: options.sandbox,
      allowLocal: options.allowLocal,
    });
    if (baseline.exitCode !== 0 || baseline.status !== 'BASELINE_CONFIRMED_ABSENT') {
      reasons.push(`baseline check not confirmed absent (exit ${baseline.exitCode}, status ${baseline.status})`);
    }

    // Step 4 - reference implementation on an isolated copy of the same baseline.
    await copyTree(snapshotDir, referenceDir);
    linkNodeModules(referenceDir, depsSource);
    const applied = await applyPatch(referenceDir, bundle.patchPath);
    if (!applied.applied) {
      reasons.push(`reference patch did not apply: ${applied.stderr.slice(0, 300)}`);
    } else {
      // Steps 5-7 - task tests + regressions on the reference implementation.
      reference = await runTester({
        bundleDir: bundle.dir,
        target: referenceDir,
        mode: 'present',
        dbUrl: options.dbUrl,
        reportDir: path.join(reportsDir, 'runs', `present-${stamp}`),
        sandbox: options.sandbox,
        allowLocal: options.allowLocal,
      });
      if (reference.exitCode !== 0 || reference.status !== 'UPDATED_FEATURE_VERIFIED') {
        reasons.push(`reference verification failed (exit ${reference.exitCode}, status ${reference.status})`);
      }
    }

    const regressionCounts = reference.summary.regression;
    const regression = {
      passed: Boolean(regressionCounts && regressionCounts.total > 0 && regressionCounts.passed === regressionCounts.total),
      detail: regressionCounts ? `${regressionCounts.passed}/${regressionCounts.total} regression checks passed` : 'no regression checks executed',
    };
    if (!regression.passed) reasons.push(`regression: ${regression.detail}`);

    // Step 8 - test integrity after patch application.
    const integrityAfter = recheckIntegrity(bundle);
    const protectedIntersection = extractPatchPaths(readText(bundle.patchPath)).filter((entry) =>
      bundle.seed.scope.protectedPaths.some((protectedPath: string) => entry.path === protectedPath || entry.path.startsWith(protectedPath.replace(/\/$/, '') + '/'))
    );
    const testIntegrity = {
      passed: integrityBefore.passed && integrityAfter.passed && protectedIntersection.length === 0,
      detail: protectedIntersection.length > 0
        ? `patch touches protected paths: ${protectedIntersection.map((entry) => entry.path).join(', ')}`
        : integrityAfter.detail,
    };
    if (!testIntegrity.passed) reasons.push(`test integrity: ${testIntegrity.detail}`);

    // Step 9 - meaningful behavioural change.
    const acceptance = reference.summary.acceptance;
    const baselineAcceptance = baseline.summary.acceptance;
    const sourceFiles = extractPatchPaths(readText(bundle.patchPath)).filter((entry) => !entry.path.startsWith('tests/') && !entry.path.startsWith('tester/'));
    const meaningfulChange = {
      passed:
        sourceFiles.length > 0 &&
        Boolean(baselineAcceptance && baselineAcceptance.passed === 0 && baselineAcceptance.total > 0) &&
        Boolean(acceptance && acceptance.total > 0 && acceptance.passed === acceptance.total),
      detail:
        `patch touches ${sourceFiles.length} source file(s); baseline acceptance ` +
        `${baselineAcceptance ? `${baselineAcceptance.passed}/${baselineAcceptance.total}` : 'n/a'}, ` +
        `reference acceptance ${acceptance ? `${acceptance.passed}/${acceptance.total}` : 'n/a'}`,
    };
    if (!meaningfulChange.passed) reasons.push(`meaningful change: ${meaningfulChange.detail}`);

    // Mutation - the tester must detect a deliberately broken reference.
    if (options.includeMutation !== false && applied.applied) {
      await copyTree(referenceDir, mutationDir, { excludedDirs: ['node_modules', '.git'] });
      linkNodeModules(mutationDir, depsSource);
      const mutationApplied = applyMutation(mutationDir, bundle.seed.mutation);
      if (!mutationApplied.applied) {
        reasons.push(`mutation not applied: ${mutationApplied.detail}`);
      } else {
        mutation = await runTester({
          bundleDir: bundle.dir,
          target: mutationDir,
          mode: 'present',
          dbUrl: options.dbUrl,
          reportDir: path.join(reportsDir, 'runs', `mutation-${stamp}`),
          sandbox: options.sandbox,
          allowLocal: options.allowLocal,
        });
        const detected = mutation.exitCode === 1 && (mutation.status === 'UPDATED_FEATURE_FAILED' || mutation.status === 'FEATURE_NOT_PRESENT');
        if (!detected) reasons.push(`mutation was not detected (exit ${mutation.exitCode}, status ${mutation.status})`);
      }
    }
  } catch (error: any) {
    reasons.push(`execution error: ${error.message}`);
  } finally {
    await removeTree(runRoot).catch(() => {});
  }

  let verdict: ValidationSummary['verdict'];
  if (reasons.length === 0) verdict = 'VALIDATED';
  else if (reasons.some((reason) => reason.startsWith('execution error') || reason.includes('INCONCLUSIVE'))) verdict = 'INCONCLUSIVE';
  else verdict = 'FAILED';

  const summary: ValidationSummary = {
    taskId: challenge.taskId,
    verdict,
    reasons,
    baseline,
    reference,
    mutation,
    regression: {
      passed: Boolean(reference.summary.regression && reference.summary.regression.total > 0 && reference.summary.regression.passed === reference.summary.regression.total),
      detail: reference.summary.regression ? `${reference.summary.regression.passed}/${reference.summary.regression.total}` : 'not executed',
    },
    testIntegrity: recheckIntegrity(bundle),
    meaningfulChange: {
      passed: false,
      detail: '',
    },
    patchPolicy: { passed: policy.valid, detail: policy.valid ? `${policy.paths.length} file(s) in scope` : policy.violations.join('; ') },
    reports,
  };

  // Re-derive the two composite results for the persisted summary.
  const baselineAcceptance = baseline.summary.acceptance;
  const referenceAcceptance = reference.summary.acceptance;
  summary.meaningfulChange = {
    passed:
      Boolean(baselineAcceptance && baselineAcceptance.passed === 0 && baselineAcceptance.total > 0) &&
      Boolean(referenceAcceptance && referenceAcceptance.total > 0 && referenceAcceptance.passed === referenceAcceptance.total),
    detail: `baseline ${baselineAcceptance ? `${baselineAcceptance.passed}/${baselineAcceptance.total}` : 'n/a'}; reference ${referenceAcceptance ? `${referenceAcceptance.passed}/${referenceAcceptance.total}` : 'n/a'}`,
  };

  const writeReport = (name: string, value: unknown): void => {
    const file = path.join(reportsDir, name);
    writeJson(file, value);
    reports[name] = path.relative(bundle.dir, file);
  };
  writeReport('baseline-report.json', { meta: { generatedAt: new Date().toISOString(), mode: 'absent' }, run: baseline });
  writeReport('reference-report.json', { meta: { generatedAt: new Date().toISOString(), mode: 'present' }, run: reference });
  writeReport('regression-report.json', summary.regression);
  writeReport('mutation-report.json', mutation ?? { status: 'NOT_RUN' });
  writeReport('final-validation-report.json', {
    taskId: summary.taskId,
    verdict: summary.verdict,
    reasons: summary.reasons,
    baseline: { status: baseline.status, exitCode: baseline.exitCode },
    reference: { status: reference.status, exitCode: reference.exitCode },
    mutation: mutation ? { status: mutation.status, exitCode: mutation.exitCode } : null,
    regression: summary.regression,
    testIntegrity: summary.testIntegrity,
    meaningfulChange: summary.meaningfulChange,
    patchPolicy: summary.patchPolicy,
    generatedAt: new Date().toISOString(),
  });

  const taskPath = path.join(bundle.dir, 'challenge', 'task.json');
  const updated = readJsonFile<Challenge>(taskPath);
  updated.validation = {
    baselineResult: baseline.status,
    referenceResult: reference.status,
    regressionResult: summary.regression.detail,
    testIntegrityResult: summary.testIntegrity.passed ? 'PASS' : `FAIL: ${summary.testIntegrity.detail}`,
    meaningfulChangeResult: summary.meaningfulChange.passed ? 'PASS' : `FAIL: ${summary.meaningfulChange.detail}`,
    mutationResult: mutation ? `${mutation.status} (exit ${mutation.exitCode})` : 'NOT_RUN',
  };
  writeJson(taskPath, updated);
  refreshBundleManifest(bundle.dir);

  writeText(
    path.join(reportsDir, 'VALIDATION_SUMMARY.md'),
    [
      `# Validation summary - ${summary.taskId}`,
      '',
      `**Verdict:** ${summary.verdict}`,
      '',
      `| Stage | Status | Exit | Summary |`,
      `|---|---|---:|---|`,
      `| Baseline (absent) | ${baseline.status} | ${baseline.exitCode} | ${JSON.stringify(baseline.summary)} |`,
      `| Reference (present) | ${reference.status} | ${reference.exitCode} | ${JSON.stringify(reference.summary)} |`,
      `| Mutation (present, expected failure) | ${mutation?.status ?? 'NOT_RUN'} | ${mutation?.exitCode ?? ''} | ${JSON.stringify(mutation?.summary ?? {})} |`,
      '',
      `- Regression: ${summary.regression.detail}`,
      `- Test integrity: ${summary.testIntegrity.passed ? 'PASS' : summary.testIntegrity.detail}`,
      `- Meaningful change: ${summary.meaningfulChange.detail}`,
      `- Patch policy: ${summary.patchPolicy.detail}`,
      summary.reasons.length ? `\n## Reasons\n${summary.reasons.map((reason) => `- ${reason}`).join('\n')}` : '',
    ].join('\n')
  );

  return summary;
}
