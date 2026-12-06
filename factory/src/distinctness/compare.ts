import path from 'node:path';
import { exists, listDir, readJsonFile, readText, writeJson, writeText } from '../utils/fs.ts';
import { extractPatchPaths } from '../reference-solution/patch.ts';
import { sha256Text } from '../utils/hash.ts';
import type { Challenge } from '../core/challenge-types.ts';

export interface TaskProfile {
  taskId: string;
  title: string;
  files: string[];
  requirementsText: string;
  testNames: string[];
  patchAddedLines: string;
  patchHash: string;
}

export interface PairComparison {
  a: string;
  b: string;
  fileJaccard: number;
  requirementSimilarity: number;
  testSimilarity: number;
  patchSimilarity: number;
  flagged: boolean;
}

export interface DistinctnessReport {
  generatedAt: string;
  tasks: Array<{ taskId: string; title: string; files: string[] }>;
  pairs: PairComparison[];
  exactDuplicates: Array<{ a: string; b: string; reason: string }>;
  summary: { tasks: number; flaggedPairs: number; verdict: 'DISTINCT' | 'REVIEW' | 'DUPLICATE' };
}

const tokenise = (text: string): Set<string> =>
  new Set(
    text
      .toLowerCase()
      .split(/[^a-z0-9_]+/)
      .filter((token) => token.length > 2)
  );

const jaccard = (a: Set<string>, b: Set<string>): number => {
  if (a.size === 0 && b.size === 0) return 1;
  let intersection = 0;
  for (const value of a) if (b.has(value)) intersection += 1;
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
};

const round = (value: number): number => Math.round(value * 1000) / 1000;

export function profileBundle(bundleDir: string): TaskProfile {
  const challenge = readJsonFile<Challenge>(path.join(bundleDir, 'challenge', 'task.json'));
  const patch = readText(path.join(bundleDir, 'reference', 'solution.patch'));
  const checksPath = path.join(bundleDir, 'tester', 'checks.mjs');
  const checksText = exists(checksPath) ? readText(checksPath) : '';
  const testNames = [...checksText.matchAll(/name:\s*'([^']+)'/g)].map((match) => match[1]);
  const patchAddedLines = patch
    .split('\n')
    .filter((line) => line.startsWith('+') && !line.startsWith('+++'))
    .join('\n');
  return {
    taskId: challenge.taskId,
    title: challenge.title,
    files: [...new Set([...challenge.scope.affectedModules, ...extractPatchPaths(patch).map((entry) => entry.path)])].sort(),
    requirementsText: [
      challenge.description,
      ...challenge.requirements.functional.map((requirement) => requirement.statement),
      ...challenge.requirements.nonFunctional.map((requirement) => requirement.statement),
      ...challenge.acceptanceCriteria.map((criterion) => `${criterion.description} ${criterion.expectedBehaviour}`),
    ].join(' '),
    testNames,
    patchAddedLines,
    patchHash: sha256Text(patch),
  };
}

export function compareChallenges(batchDir: string): DistinctnessReport {
  const profiles = listDir(batchDir)
    .map((entry) => path.join(batchDir, entry))
    .filter((directory) => exists(path.join(directory, 'challenge', 'task.json')))
    .map(profileBundle);

  const pairs: PairComparison[] = [];
  const exactDuplicates: DistinctnessReport['exactDuplicates'] = [];

  for (let i = 0; i < profiles.length; i += 1) {
    for (let j = i + 1; j < profiles.length; j += 1) {
      const a = profiles[i];
      const b = profiles[j];
      const fileJaccard = round(jaccard(new Set(a.files), new Set(b.files)));
      const requirementSimilarity = round(jaccard(tokenise(a.requirementsText), tokenise(b.requirementsText)));
      const testSimilarity = round(jaccard(tokenise(a.testNames.join(' ')), tokenise(b.testNames.join(' '))));
      const patchSimilarity = round(jaccard(tokenise(a.patchAddedLines), tokenise(b.patchAddedLines)));
      // Shared files alone are not duplication: distinct challenges can legitimately
      // target the same large module. Flag on requirement or patch similarity.
      const flagged = requirementSimilarity >= 0.6 || patchSimilarity >= 0.5;
      pairs.push({ a: a.taskId, b: b.taskId, fileJaccard, requirementSimilarity, testSimilarity, patchSimilarity, flagged });
      if (a.patchHash === b.patchHash) exactDuplicates.push({ a: a.taskId, b: b.taskId, reason: 'identical reference patch' });
      else if (a.requirementsText === b.requirementsText) exactDuplicates.push({ a: a.taskId, b: b.taskId, reason: 'identical requirement text' });
    }
  }

  const flaggedPairs = pairs.filter((pair) => pair.flagged).length;
  const verdict: DistinctnessReport['summary']['verdict'] =
    exactDuplicates.length > 0 ? 'DUPLICATE' : flaggedPairs > 0 ? 'REVIEW' : 'DISTINCT';

  return {
    generatedAt: new Date().toISOString(),
    tasks: profiles.map((profile) => ({ taskId: profile.taskId, title: profile.title, files: profile.files })),
    pairs,
    exactDuplicates,
    summary: { tasks: profiles.length, flaggedPairs, verdict },
  };
}

export function writeDistinctnessReport(report: DistinctnessReport, outDir: string): { markdown: string; json: string } {
  const markdown = path.join(outDir, 'CHALLENGE_VARIATION_REPORT.md');
  const json = path.join(outDir, 'challenge_variation.json');
  writeJson(json, report);
  writeText(
    markdown,
    [
      '# Challenge variation report',
      '',
      `Generated: ${report.generatedAt}`,
      `Tasks compared: ${report.summary.tasks}`,
      `Verdict: **${report.summary.verdict}** (flagged pairs: ${report.summary.flaggedPairs})`,
      '',
      '## Pairwise comparison',
      '',
      '| A | B | File Jaccard | Requirement similarity | Test similarity | Patch similarity | Flagged |',
      '|---|---|---:|---:|---:|---:|:---:|',
      ...report.pairs.map(
        (pair) =>
          `| ${pair.a} | ${pair.b} | ${pair.fileJaccard} | ${pair.requirementSimilarity} | ${pair.testSimilarity} | ${pair.patchSimilarity} | ${pair.flagged ? 'REVIEW' : 'ok'} |`
      ),
      '',
      '## Method',
      '',
      '- **File Jaccard:** overlap of affected modules plus files touched by the reference patch.',
      '- **Requirement similarity:** token-set Jaccard over description, functional/non-functional statements and acceptance criteria.',
      '- **Test similarity:** token-set Jaccard over the generated check names.',
      '- **Patch similarity:** token-set Jaccard over added patch lines.',
      '- **Flag rule:** requirement similarity >= 0.6 or patch similarity >= 0.5. File overlap is reported but not treated as duplication on its own, because distinct challenges may target the same module.',
      '',
      '## Exact duplicates',
      '',
      report.exactDuplicates.length ? report.exactDuplicates.map((entry) => `- ${entry.a} vs ${entry.b}: ${entry.reason}`).join('\n') : 'None.',
      '',
      '## Limitations',
      '',
      '- Lexical similarity is a proxy; it can miss semantic duplicates phrased differently and can over-flag shared vocabulary.',
      '- No embedding or LLM-assisted semantic comparison is claimed in this offline run.',
      '',
    ].join('\n')
  );
  return { markdown, json };
}
