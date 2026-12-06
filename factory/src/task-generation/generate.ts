import path from 'node:path';
import fs from 'node:fs';
import { ensureDir, readText, writeJson, writeText } from '../utils/fs.ts';
import { renderList, renderNumbered, renderTemplate } from '../utils/template.ts';
import { sha256File, sha256Text } from '../utils/hash.ts';
import type { Challenge } from '../core/challenge-types.ts';
import type { RepositoryInventory } from '../repository/inventory.ts';
import type { RepositoryKnowledge } from '../intelligence/extract.ts';
import { checkGrounding, loadSeeds, type LoadedSeed } from './catalog.ts';
import { assertValidChallenge } from './schema.ts';
import { renderTesterFiles, TESTER_VERSION } from '../change-specific-tester/render.ts';
import { collectBundleFiles } from '../challenge-validation/bundle.ts';

export interface GenerationProvider {
  name: string;
  model: string | null;
  mode: 'deterministic-catalog' | 'llm-assisted';
}

export interface GenerateOptions {
  repoRoot: string;
  seedRoot: string;
  templateRoot: string;
  outRoot: string;
  count: number;
  inventory: RepositoryInventory;
  knowledge: RepositoryKnowledge;
  baselineRevision: string | null;
  snapshotHash: string;
  provider: GenerationProvider;
  reviewChallenge?: (loaded: LoadedSeed, challenge: Challenge) => Promise<{ decision: 'accept' | 'reject'; rationale: string; simulated: boolean } | null>;
}

export interface GenerateOutcome {
  generated: Array<{ taskId: string; title: string; directory: string }>;
  skipped: Array<{ taskId: string; reasons: string[] }>;
}

function affectedFiles(loaded: LoadedSeed): string[] {
  return [...new Set([...loaded.seed.scope.affectedModules])].sort();
}

export function buildChallenge(options: {
  loaded: LoadedSeed;
  inventory: RepositoryInventory;
  baselineRevision: string | null;
  snapshotHash: string;
  createdAt: string;
  provider: GenerationProvider;
}): Challenge {
  const { loaded, inventory, baselineRevision, snapshotHash, createdAt, provider } = options;
  const { seed } = loaded;
  const patchHash = sha256File(loaded.patchPath);
  const topLanguage = inventory.languages[0]?.language ?? 'unknown';

  return {
    taskId: seed.taskId,
    schemaVersion: '1.0',
    title: seed.title,
    description: `${seed.problem} Required: ${seed.requiredBehaviour}`,
    category: seed.category,
    difficulty: seed.difficulty,
    tags: seed.tags,
    createdAt,
    repository: {
      name: inventory.name,
      baselineRevision,
      snapshotHash,
      language: topLanguage,
      framework: inventory.frameworks,
    },
    requirements: {
      functional: seed.functionalRequirements.map((statement, index) => ({
        id: `FR-${index + 1}`,
        statement,
      })),
      nonFunctional: seed.nonFunctionalRequirements.map((statement, index) => ({
        id: `NFR-${index + 1}`,
        statement,
      })),
      constraints: seed.constraints,
      exclusions: seed.exclusions,
    },
    acceptanceCriteria: seed.acceptance.map((criterion) => ({
      id: criterion.id,
      description: criterion.description,
      expectedBehaviour: criterion.expectedBehaviour,
      verificationMethod: criterion.verificationMethod,
      checkIds: criterion.checkIds,
    })),
    scope: seed.scope,
    edgeCases: seed.edgeCases,
    environment: {
      language: topLanguage,
      runtime: `Node.js ${process.version}`,
      dependencyInstall: 'npm ci in the target repository',
      database: 'PostgreSQL through DATABASE_URL',
    },
    setupInstructions:
      'Install dependencies with `npm ci` in the target repository, provide `DATABASE_URL` and `JWT_SECRET`, then start the server with `npm run dev:server` (Express on PORT, default 3001).',
    executionInstructions:
      'Run the standalone tester: `node tester/verify.mjs --target <repo> --expect present --db-url <disposable-db>` (or `node tests/run-tests.mjs --target <repo> --db-url <db>`). Baseline absence uses `--expect absent` against the recorded baseline revision.',
    referenceSolution: {
      patchPath: 'reference/solution.patch',
      patchHash,
      implementationStatus: 'provided',
    },
    tests: {
      testPaths: ['tester/verify.mjs', 'tests/run-tests.mjs', 'tests/test-manifest.json'],
      testManifest: 'tests/test-manifest.json',
      testHashes: {},
    },
    changeSpecificTester: {
      path: 'tester/verify.mjs',
      testerVersion: TESTER_VERSION,
      manifestPath: 'tester/verification-manifest.json',
    },
    validation: {
      baselineResult: 'PENDING',
      referenceResult: 'PENDING',
      regressionResult: 'PENDING',
      testIntegrityResult: 'PENDING',
      meaningfulChangeResult: 'PENDING',
      mutationResult: 'PENDING',
    },
    distinctness: {
      affectedFiles: affectedFiles(loaded),
      requirementTokens: seed.functionalRequirements.join(' ').split(/\s+/).filter(Boolean).length,
      comparedTo: [],
    },
    repeatability: {
      runs: 0,
      consistent: null,
      notes: 'Not yet executed.',
    },
    provenance: {
      generatedBy: 'coding-task-factory v1.0.0',
      provider: provider.name,
      model: provider.model,
      generationMode: provider.mode,
      sourceEvidence: seed.evidence,
    },
    limitations: [
      ...seed.limitations,
      'Challenge generation in this environment uses a curated, repository-grounded catalog; the LLM provider path is implemented but not exercised.',
    ],
  };
}

export function renderTaskMarkdown(challenge: Challenge, loaded: LoadedSeed, templateRoot: string): string {
  const { seed } = loaded;
  const template = readText(path.join(templateRoot, 'task', 'TASK.md.tpl'));
  return renderTemplate(template, {
    TITLE: challenge.title,
    TASK_ID: challenge.taskId,
    CATEGORY: challenge.category,
    DIFFICULTY: challenge.difficulty,
    REPOSITORY_NAME: challenge.repository.name,
    BASELINE_REVISION: challenge.repository.baselineRevision ?? 'unknown (non-git snapshot)',
    SNAPSHOT_HASH: challenge.repository.snapshotHash,
    LANGUAGE: challenge.repository.language,
    FRAMEWORKS: challenge.repository.framework.length ? challenge.repository.framework.join(', ') : 'no framework detected',
    EVIDENCE: seed.evidence.map((entry) => `- \`${entry.file}\` — ${entry.detail}`).join('\n'),
    PROBLEM: seed.problem,
    CURRENT_BEHAVIOUR: seed.currentBehaviour,
    REQUIRED_BEHAVIOUR: seed.requiredBehaviour,
    FUNCTIONAL_REQUIREMENTS: seed.functionalRequirements.map((entry) => `- ${entry}`).join('\n'),
    NON_FUNCTIONAL_REQUIREMENTS: seed.nonFunctionalRequirements.map((entry) => `- ${entry}`).join('\n'),
    CONSTRAINTS: seed.constraints.map((entry) => `- ${entry}`).join('\n'),
    EXCLUSIONS: seed.exclusions.map((entry) => `- ${entry}`).join('\n'),
    AFFECTED_MODULES: seed.scope.affectedModules.map((entry) => `- \`${entry}\``).join('\n'),
    ALLOWED_PATHS: seed.scope.allowedPaths.map((entry) => `- \`${entry}\``).join('\n'),
    PROTECTED_PATHS: seed.scope.protectedPaths.map((entry) => `- \`${entry}\``).join('\n'),
    ACCEPTANCE: seed.acceptance
      .map((criterion) => `- **${criterion.id}** ${criterion.description}\n  - Expected: ${criterion.expectedBehaviour}\n  - Verified by: ${criterion.verificationMethod} (checks ${criterion.checkIds.join(', ')})`)
      .join('\n'),
    EDGE_CASES: seed.edgeCases.map((entry) => `- ${entry}`).join('\n'),
    SETUP_INSTRUCTIONS: challenge.setupInstructions,
    EXECUTION_INSTRUCTIONS: challenge.executionInstructions,
    LIMITATIONS: renderList(challenge.limitations),
  });
}

export function renderRequirementsMarkdown(challenge: Challenge, loaded: LoadedSeed): string {
  const { seed } = loaded;
  const lines: string[] = [
    `# Requirements — ${challenge.taskId}: ${challenge.title}`,
    '',
    '## Functional',
    ...seed.functionalRequirements.map((entry, index) => `- **FR-${index + 1}**: ${entry}`),
    '',
    '## Non-functional',
    ...seed.nonFunctionalRequirements.map((entry, index) => `- **NFR-${index + 1}**: ${entry}`),
    '',
    '## Acceptance criteria',
    ...seed.acceptance.map(
      (criterion) =>
        `- **${criterion.id}** ${criterion.description}\n  - Expected: ${criterion.expectedBehaviour}\n  - Tester checks: ${criterion.checkIds.join(', ')}`
    ),
    '',
    '## Constraints',
    ...seed.constraints.map((entry) => `- ${entry}`),
    '',
    '## Exclusions',
    ...seed.exclusions.map((entry) => `- ${entry}`),
    '',
    '## Edge cases',
    ...seed.edgeCases.map((entry) => `- ${entry}`),
    '',
    '## Traceability',
    '',
    '| Criterion | Tester checks |',
    '|---|---|',
    ...seed.acceptance.map((criterion) => `| ${criterion.id} | ${criterion.checkIds.join(', ')} |`),
    '',
  ];
  return lines.join('\n');
}

/**
 * Generate one bundle for a grounded seed: task documents, reference patch,
 * acceptance wrapper, change-specific tester and provenance.
 */
export function writeChallengeBundle(options: {
  challenge: Challenge;
  loaded: LoadedSeed;
  templateRoot: string;
  bundleDir: string;
}): void {
  const { challenge, loaded, templateRoot, bundleDir } = options;

  const challengeDir = path.join(bundleDir, 'challenge');
  const referenceDir = path.join(bundleDir, 'reference');
  const testsDir = path.join(bundleDir, 'tests');
  const testerDir = path.join(bundleDir, 'tester');
  const validationDir = path.join(bundleDir, 'validation');
  const provenanceDir = path.join(bundleDir, 'provenance');
  for (const directory of [challengeDir, referenceDir, testsDir, testerDir, validationDir, provenanceDir]) {
    ensureDir(directory);
  }

  const tester = renderTesterFiles({ challenge, loaded, templateRoot, testerDir });

  challenge.tests.testHashes = {
    'tester/checks.mjs': tester.hashes['checks.mjs'],
    'tester/engine.mjs': tester.hashes['engine.mjs'],
    'tester/verify.mjs': tester.hashes['verify.mjs'],
    'tester/verification-manifest.json': tester.hashes['verification-manifest.json'],
  };

  assertValidChallenge(challenge);
  writeJson(path.join(challengeDir, 'task.json'), challenge);
  writeText(path.join(challengeDir, 'TASK.md'), renderTaskMarkdown(challenge, loaded, templateRoot));
  writeText(path.join(challengeDir, 'requirements.md'), renderRequirementsMarkdown(challenge, loaded));

  fs.copyFileSync(loaded.patchPath, path.join(referenceDir, 'solution.patch'));
  writeJson(path.join(referenceDir, 'solution-manifest.json'), {
    taskId: challenge.taskId,
    patchPath: 'reference/solution.patch',
    patchHash: challenge.referenceSolution.patchHash,
    implementationStatus: challenge.referenceSolution.implementationStatus,
    filesTouched: loaded.seed.scope.affectedModules,
    allowedPaths: loaded.seed.scope.allowedPaths,
    protectedPaths: loaded.seed.scope.protectedPaths,
    howToApply: 'From a copy of the baseline repository: `git apply reference/solution.patch`',
    generatedBy: challenge.provenance.generatedBy,
  });
  writeText(
    path.join(referenceDir, 'README.md'),
    `# Reference solution for ${challenge.taskId}\n\n` +
      `- Patch: \`solution.patch\` (SHA-256 \`${challenge.referenceSolution.patchHash}\`)\n` +
      `- Baseline revision: \`${challenge.repository.baselineRevision ?? 'unknown'}\`\n` +
      `- Apply to a disposable copy of the baseline: \`git apply reference/solution.patch\`\n\n` +
      `The patch is a reference, not the only acceptable solution. The tester verifies behaviour, not implementation shape.\n`
  );

  const testManifest = {
    taskId: challenge.taskId,
    tester: 'tester/verify.mjs',
    howToRun: 'node tests/run-tests.mjs --target <repo> --db-url <disposable-db>',
    criteria: challenge.acceptanceCriteria.map((criterion) => ({ criterion: criterion.id, checkIds: criterion.checkIds })),
    expectedChecks: [...new Set(challenge.acceptanceCriteria.flatMap((criterion) => criterion.checkIds))],
    categories: ['acceptance', 'edge', 'security', 'regression'],
    integrity: {
      checksHash: tester.hashes['checks.mjs'],
      engineHash: tester.hashes['engine.mjs'],
      verifyHash: tester.hashes['verify.mjs'],
      note: 'The validation pipeline recomputes these hashes and fails test integrity if they drift.',
    },
  };
  writeJson(path.join(testsDir, 'test-manifest.json'), testManifest);
  ensureDir(path.join(testsDir, 'acceptance'));
  writeText(
    path.join(testsDir, 'acceptance', 'README.md'),
    `# Acceptance suite\n\n` +
      `The acceptance suite for ${challenge.taskId} is the change-specific tester in \`../tester/\`.\n` +
      `Its checks are mapped to acceptance criteria in \`../test-manifest.json\`.\n\n` +
      `Run everything with:\n\n\`\`\`bash\nnode tests/run-tests.mjs --target <repo> --db-url <disposable-db>\n\`\`\`\n\n` +
      `The tester report categorises each check as acceptance, edge, security or regression.\n`
  );
  writeText(
    path.join(testsDir, 'run-tests.mjs'),
    renderTemplate(readText(path.join(templateRoot, 'verification', 'tests-runner.mjs.tpl')), {
      TASK_ID: challenge.taskId,
      TITLE: challenge.title,
    })
  );

  writeText(
    path.join(validationDir, 'README.md'),
    'This directory receives baseline, reference, regression, mutation and final validation reports produced by `ctf validate`.\n'
  );
  writeJson(path.join(provenanceDir, 'seed.json'), loaded.seed);
  writeJson(path.join(provenanceDir, 'repository-intelligence.json'), {
    taskId: challenge.taskId,
    repository: challenge.repository,
    sourceEvidence: loaded.seed.evidence,
    generatedAt: challenge.createdAt,
    generator: challenge.provenance,
  });

  writeJson(path.join(bundleDir, 'bundle-manifest.json'), {
    taskId: challenge.taskId,
    schemaVersion: '1.0',
    createdAt: challenge.createdAt,
    files: collectBundleFiles(bundleDir),
  });
}

export async function generateChallenges(options: GenerateOptions): Promise<GenerateOutcome> {
  const seeds = loadSeeds(options.seedRoot);
  const outcome: GenerateOutcome = { generated: [], skipped: [] };
  const createdAt = new Date().toISOString();

  for (const loaded of seeds) {
    if (outcome.generated.length >= options.count) {
      outcome.skipped.push({ taskId: loaded.seed.taskId, reasons: ['not selected: --count reached'] });
      continue;
    }
    if (!loaded.checksPath || !loaded.patchPath) {
      outcome.skipped.push({ taskId: loaded.seed.taskId, reasons: ['seed is missing checks.mjs or solution.patch'] });
      continue;
    }
    const grounding = checkGrounding(loaded.seed, options.repoRoot);
    if (!grounding.grounded) {
      outcome.skipped.push({ taskId: loaded.seed.taskId, reasons: grounding.reasons });
      continue;
    }
    const challenge = buildChallenge({
      loaded,
      inventory: options.inventory,
      baselineRevision: options.baselineRevision,
      snapshotHash: options.snapshotHash,
      createdAt,
      provider: options.provider,
    });
    if (options.reviewChallenge) {
      const review = await options.reviewChallenge(loaded, challenge);
      if (review) {
        challenge.provenance.aiReview = {
          provider: options.provider.name,
          model: options.provider.model,
          simulated: review.simulated,
          decision: review.decision,
          rationale: review.rationale,
        };
        if (review.decision === 'reject') {
          outcome.skipped.push({ taskId: loaded.seed.taskId, reasons: [`AI review rejected the task: ${review.rationale}`] });
          continue;
        }
      }
    }
    const bundleDir = path.join(options.outRoot, challenge.taskId);
    ensureDir(bundleDir);
    writeChallengeBundle({ challenge, loaded, templateRoot: options.templateRoot, bundleDir });
    outcome.generated.push({ taskId: challenge.taskId, title: challenge.title, directory: bundleDir });
  }

  return outcome;
}
