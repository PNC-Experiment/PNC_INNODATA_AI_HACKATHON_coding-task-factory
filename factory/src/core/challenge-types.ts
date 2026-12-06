export interface Requirement {
  id: string;
  statement: string;
  evidence?: string;
}

export interface AcceptanceCriterion {
  id: string;
  description: string;
  expectedBehaviour: string;
  verificationMethod: string;
  checkIds: string[];
}

export interface ChallengeRepositoryRef {
  name: string;
  baselineRevision: string | null;
  snapshotHash: string;
  language: string;
  framework: string[];
}

export interface ReferenceSolutionRef {
  patchPath: string;
  patchHash: string;
  implementationStatus: 'provided' | 'generated' | 'missing';
}

export interface TestRef {
  testPaths: string[];
  testManifest: string;
  testHashes: Record<string, string>;
}

export interface TesterRef {
  path: string;
  testerVersion: string;
  manifestPath: string;
}

export interface ValidationRef {
  baselineResult: string;
  referenceResult: string;
  regressionResult: string;
  testIntegrityResult: string;
  meaningfulChangeResult: string;
  mutationResult?: string;
}

export interface Challenge {
  taskId: string;
  schemaVersion: '1.0';
  title: string;
  description: string;
  category: string;
  difficulty: 'easy' | 'medium' | 'hard';
  tags: string[];
  createdAt: string;
  repository: ChallengeRepositoryRef;
  requirements: {
    functional: Requirement[];
    nonFunctional: Requirement[];
    constraints: string[];
    exclusions: string[];
  };
  acceptanceCriteria: AcceptanceCriterion[];
  scope: {
    affectedModules: string[];
    allowedPaths: string[];
    protectedPaths: string[];
  };
  edgeCases: string[];
  environment: {
    language: string;
    runtime: string;
    dependencyInstall: string;
    database: string;
  };
  setupInstructions: string;
  executionInstructions: string;
  referenceSolution: ReferenceSolutionRef;
  tests: TestRef;
  changeSpecificTester: TesterRef;
  validation: ValidationRef;
  distinctness: {
    affectedFiles: string[];
    requirementTokens: number;
    comparedTo: Array<{ taskId: string; fileJaccard: number; requirementSimilarity: number; patchSimilarity: number }>;
  };
  repeatability: {
    runs: number;
    consistent: boolean | null;
    notes: string;
  };
  provenance: {
    generatedBy: string;
    provider: string;
    model: string | null;
    generationMode: 'deterministic-catalog' | 'llm-assisted';
    sourceEvidence: Array<{ file: string; detail: string }>;
    aiReview?: {
      provider: string;
      model: string | null;
      simulated: boolean;
      decision: 'accept' | 'reject';
      rationale: string;
    };
  };
  limitations: string[];
}
