import path from 'node:path';
import { exists, listDir, readJsonFile, readText } from '../utils/fs.ts';

export interface SeedAcceptance {
  id: string;
  description: string;
  expectedBehaviour: string;
  verificationMethod: string;
  checkIds: string[];
}

export interface ChallengeSeed {
  taskId: string;
  slug: string;
  title: string;
  category: string;
  difficulty: 'easy' | 'medium' | 'hard';
  tags: string[];
  area: string;
  anchor: { file: string; mustContain: string[]; mustNotContain: string[] };
  evidence: Array<{ file: string; detail: string }>;
  problem: string;
  currentBehaviour: string;
  requiredBehaviour: string;
  functionalRequirements: string[];
  nonFunctionalRequirements: string[];
  constraints: string[];
  exclusions: string[];
  acceptance: SeedAcceptance[];
  edgeCases: string[];
  scope: { affectedModules: string[]; allowedPaths: string[]; protectedPaths: string[] };
  mutation: { file: string; find: string; replace: string };
  limitations: string[];
}

export interface LoadedSeed {
  seed: ChallengeSeed;
  directory: string;
  checksPath: string;
  patchPath: string;
}

/**
 * Load every challenge seed from `<seedRoot>/challenges/<ID>/seed.json`.
 * A seed is only usable if its checks module and reference patch exist too.
 */
export function loadSeeds(seedRoot: string): LoadedSeed[] {
  const challengesDir = path.join(seedRoot, 'challenges');
  const loaded: LoadedSeed[] = [];
  for (const entry of listDir(challengesDir)) {
    const directory = path.join(challengesDir, entry);
    const seedPath = path.join(directory, 'seed.json');
    const checksPath = path.join(directory, 'checks.mjs');
    const patchPath = path.join(directory, 'solution.patch');
    if (!exists(seedPath)) continue;
    const seed = readJsonFile<ChallengeSeed>(seedPath);
    loaded.push({
      seed,
      directory,
      checksPath: exists(checksPath) ? checksPath : '',
      patchPath: exists(patchPath) ? patchPath : '',
    });
  }
  return loaded.sort((a, b) => a.seed.taskId.localeCompare(b.seed.taskId));
}

export interface GroundingResult {
  grounded: boolean;
  reasons: string[];
}

/**
 * A seed is grounded only when the anchor file exists, the expected pre-change
 * symbols are present, and the post-change markers are absent (the feature is
 * not already implemented in the target).
 */
export function checkGrounding(seed: ChallengeSeed, repoRoot: string): GroundingResult {
  const reasons: string[] = [];
  const anchorPath = path.join(repoRoot, seed.anchor.file);
  if (!exists(anchorPath)) {
    return { grounded: false, reasons: [`anchor file missing: ${seed.anchor.file}`] };
  }
  const text = readText(anchorPath);
  for (const needle of seed.anchor.mustContain) {
    if (!text.includes(needle)) reasons.push(`anchor marker missing in ${seed.anchor.file}: ${needle}`);
  }
  for (const needle of seed.anchor.mustNotContain) {
    if (text.includes(needle)) reasons.push(`feature already present in ${seed.anchor.file}: ${needle}`);
  }
  for (const evidence of seed.evidence) {
    if (!exists(path.join(repoRoot, evidence.file))) reasons.push(`evidence file missing: ${evidence.file}`);
  }
  return { grounded: reasons.length === 0, reasons };
}
