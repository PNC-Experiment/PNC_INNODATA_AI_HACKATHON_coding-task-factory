import path from 'node:path';
import { copyTree, ensureDir, exists, readJsonFile, removeTree, writeJson, writeText } from '../utils/fs.ts';
import { runInSandbox, type SandboxInfo } from '../sandbox/index.ts';
import { applyPatch } from '../reference-solution/patch.ts';
import { createSnapshot, loadBundle } from '../challenge-validation/pipeline.ts';
import { refreshBundleManifest } from '../challenge-validation/bundle.ts';
import type { Challenge } from '../core/challenge-types.ts';

export interface RepeatRun {
  run: number;
  absentStatus: string;
  absentExit: number | null;
  presentStatus: string;
  presentExit: number | null;
  checkOutcomes: Record<string, boolean>;
  durationMs: number;
}

export interface RepeatOutcome {
  taskId: string;
  runs: RepeatRun[];
  consistent: boolean;
  notes: string[];
}

export interface RepeatOptions {
  bundleDir: string;
  repoPath: string;
  dbUrl: string;
  workRoot: string;
  sandbox: SandboxInfo;
  allowLocal: boolean;
  runs: number;
}

async function runOnce(options: RepeatOptions & { run: number }): Promise<RepeatRun> {
  const bundle = loadBundle(options.bundleDir);
  const startedAt = Date.now();
  const runRoot = path.join(options.workRoot, `repeat-${bundle.challenge.taskId}-${options.run}-${startedAt}`);
  const snapshot = path.join(runRoot, 'baseline');
  const reference = path.join(runRoot, 'reference');
  const depsSource = exists(path.join(options.repoPath, 'node_modules')) ? path.join(options.repoPath, 'node_modules') : null;
  ensureDir(runRoot);
  try {
    await createSnapshot({ repoPath: options.repoPath, revision: bundle.challenge.repository.baselineRevision, destination: snapshot, depsSource });
    const absentDir = path.join(runRoot, 'absent-report');
    const absent = await runInSandbox(
      process.execPath,
      [path.join(bundle.dir, 'tester', 'verify.mjs'), '--target', snapshot, '--expect', 'absent', '--db-url', options.dbUrl, '--report-dir', absentDir],
      { cwd: bundle.dir, timeoutMs: 300_000, allowLocal: options.allowLocal },
      options.sandbox
    );
    await copyTree(snapshot, reference);
    if (depsSource) (await import('node:fs')).symlinkSync(path.resolve(depsSource), path.join(reference, 'node_modules'), 'dir');
    const applied = await applyPatch(reference, path.join(bundle.dir, 'reference', 'solution.patch'));
    const presentDir = path.join(runRoot, 'present-report');
    const present = applied.applied
      ? await runInSandbox(
          process.execPath,
          [path.join(bundle.dir, 'tester', 'verify.mjs'), '--target', reference, '--expect', 'present', '--db-url', options.dbUrl, '--report-dir', presentDir],
          { cwd: bundle.dir, timeoutMs: 300_000, allowLocal: options.allowLocal },
          options.sandbox
        )
      : { code: null };

    const read = (dir: string, mode: string): any => {
      const file = path.join(dir, `latest-${mode}.json`);
      return exists(file) ? readJsonFile<any>(file) : null;
    };
    const absentReport = read(absentDir, 'absent');
    const presentReport = read(presentDir, 'present');
    const checkOutcomes: Record<string, boolean> = {};
    for (const check of presentReport?.checks ?? []) checkOutcomes[check.id] = check.passed;

    return {
      run: options.run,
      absentStatus: absentReport?.status ?? 'NO_REPORT',
      absentExit: absent.code,
      presentStatus: presentReport?.status ?? 'NO_REPORT',
      presentExit: present.code,
      checkOutcomes,
      durationMs: Date.now() - startedAt,
    };
  } finally {
    await removeTree(runRoot).catch(() => {});
  }
}

/** Run the same frozen bundle against the same baseline several times and compare outcomes. */
export async function repeatChallenge(options: RepeatOptions): Promise<RepeatOutcome> {
  const runs: RepeatRun[] = [];
  const notes: string[] = [];
  for (let run = 1; run <= options.runs; run += 1) {
    runs.push(await runOnce({ ...options, run }));
  }

  let consistent = runs.length >= 2;
  const first = runs[0];
  for (const run of runs.slice(1)) {
    if (run.absentStatus !== first.absentStatus) {
      consistent = false;
      notes.push(`run ${run.run}: absent status ${run.absentStatus} differs from run 1 (${first.absentStatus})`);
    }
    if (run.presentStatus !== first.presentStatus) {
      consistent = false;
      notes.push(`run ${run.run}: present status ${run.presentStatus} differs from run 1 (${first.presentStatus})`);
    }
    for (const [id, passed] of Object.entries(first.checkOutcomes)) {
      if (run.checkOutcomes[id] !== passed) {
        consistent = false;
        notes.push(`run ${run.run}: check ${id} flipped (${passed} -> ${run.checkOutcomes[id]})`);
      }
    }
  }
  if (runs.length < 2) notes.push('Fewer than two runs; consistency cannot be claimed.');

  const bundle = loadBundle(options.bundleDir);
  const taskPath = path.join(bundle.dir, 'challenge', 'task.json');
  const challenge = readJsonFile<Challenge>(taskPath);
  challenge.repeatability = {
    runs: runs.length,
    consistent,
    notes: notes.length ? notes.join('; ') : 'All runs produced identical statuses and per-check outcomes.',
  };
  writeJson(taskPath, challenge);

  const reportDir = path.join(bundle.dir, 'validation');
  writeJson(path.join(reportDir, 'repeatability-report.json'), { taskId: challenge.taskId, consistent, notes, runs });
  writeText(
    path.join(reportDir, 'REPEATABILITY_REPORT.md'),
    [
      `# Repeatability report - ${challenge.taskId}`,
      '',
      `**Runs:** ${runs.length}`,
      `**Consistent:** ${consistent ? 'yes' : 'no'}`,
      '',
      '| Run | Baseline | Exit | Reference | Exit | Duration (ms) |',
      '|---:|---|---:|---|---:|---:|',
      ...runs.map((run) => `| ${run.run} | ${run.absentStatus} | ${run.absentExit} | ${run.presentStatus} | ${run.presentExit} | ${run.durationMs} |`),
      '',
      notes.length ? `## Differences\n${notes.map((note) => `- ${note}`).join('\n')}` : '## Differences\nNone observed.',
      '',
      'Generation repeatability is not claimed: the deterministic catalog produces identical challenge specifications, but the LLM-assisted path is not exercised in this environment.',
    ].join('\n')
  );
  refreshBundleManifest(bundle.dir);

  return { taskId: challenge.taskId, runs, consistent, notes };
}
