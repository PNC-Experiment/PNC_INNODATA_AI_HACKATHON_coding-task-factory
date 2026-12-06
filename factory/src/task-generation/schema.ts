import type { Challenge } from '../core/challenge-types.ts';

export interface SchemaIssue {
  path: string;
  message: string;
}

const isNonEmptyString = (value: unknown): value is string =>
  typeof value === 'string' && value.trim().length > 0;

const isStringArray = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((entry) => typeof entry === 'string');

/**
 * Runtime validation for challenge objects. The authoritative machine-readable
 * contract is schemas/challenge.schema.json; this validator implements the same
 * required fields without external dependencies so the CLI runs anywhere.
 */
export function validateChallenge(value: unknown): SchemaIssue[] {
  const issues: SchemaIssue[] = [];
  const push = (path: string, message: string): void => {
    issues.push({ path, message });
  };
  if (!value || typeof value !== 'object') {
    push('$', 'challenge must be an object');
    return issues;
  }
  const challenge = value as Partial<Challenge>;

  const requiredStrings: Array<[keyof Challenge, string]> = [
    ['taskId', 'taskId'],
    ['title', 'title'],
    ['description', 'description'],
    ['category', 'category'],
    ['difficulty', 'difficulty'],
    ['createdAt', 'createdAt'],
    ['setupInstructions', 'setupInstructions'],
    ['executionInstructions', 'executionInstructions'],
  ];
  for (const [key] of requiredStrings) {
    if (!isNonEmptyString(challenge[key])) push(String(key), 'required non-empty string');
  }
  if (challenge.schemaVersion !== '1.0') push('schemaVersion', "must be '1.0'");
  if (!['easy', 'medium', 'hard'].includes(String(challenge.difficulty))) {
    push('difficulty', 'must be easy, medium or hard');
  }
  if (!/^CTF-\d{4}-\d{3,}$/.test(String(challenge.taskId))) {
    push('taskId', 'must match CTF-YYYY-NNN');
  }
  if (!isStringArray(challenge.tags)) push('tags', 'must be an array of strings');

  const repository = challenge.repository;
  if (!repository || typeof repository !== 'object') {
    push('repository', 'required object');
  } else {
    if (!isNonEmptyString(repository.name)) push('repository.name', 'required');
    if (!isNonEmptyString(repository.snapshotHash)) push('repository.snapshotHash', 'required');
    if (!isStringArray(repository.framework)) push('repository.framework', 'must be string[]');
  }

  const requirements = challenge.requirements;
  if (!requirements || typeof requirements !== 'object') {
    push('requirements', 'required object');
  } else {
    for (const key of ['functional', 'nonFunctional'] as const) {
      const list = requirements[key];
      if (!Array.isArray(list) || list.length === 0) {
        push(`requirements.${key}`, 'must be a non-empty array');
      } else {
        list.forEach((entry, index) => {
          if (!isNonEmptyString(entry?.id)) push(`requirements.${key}[${index}].id`, 'required');
          if (!isNonEmptyString(entry?.statement)) push(`requirements.${key}[${index}].statement`, 'required');
        });
      }
    }
    if (!isStringArray(requirements.constraints)) push('requirements.constraints', 'must be string[]');
    if (!isStringArray(requirements.exclusions)) push('requirements.exclusions', 'must be string[]');
  }

  if (!Array.isArray(challenge.acceptanceCriteria) || challenge.acceptanceCriteria.length === 0) {
    push('acceptanceCriteria', 'must be a non-empty array');
  } else {
    const seen = new Set<string>();
    challenge.acceptanceCriteria.forEach((criterion, index) => {
      if (!isNonEmptyString(criterion?.id)) push(`acceptanceCriteria[${index}].id`, 'required');
      else if (seen.has(criterion.id)) push(`acceptanceCriteria[${index}].id`, 'duplicate id');
      else seen.add(criterion.id);
      if (!isNonEmptyString(criterion?.description)) push(`acceptanceCriteria[${index}].description`, 'required');
      if (!isStringArray(criterion?.checkIds) || criterion.checkIds.length === 0) {
        push(`acceptanceCriteria[${index}].checkIds`, 'must reference at least one tester check');
      }
    });
  }

  const scope = challenge.scope;
  if (!scope || typeof scope !== 'object') {
    push('scope', 'required object');
  } else {
    for (const key of ['affectedModules', 'allowedPaths', 'protectedPaths'] as const) {
      if (!isStringArray(scope[key]) || scope[key].length === 0) push(`scope.${key}`, 'must be a non-empty string[]');
    }
  }

  const reference = challenge.referenceSolution;
  if (!reference || typeof reference !== 'object') {
    push('referenceSolution', 'required object');
  } else {
    if (!isNonEmptyString(reference.patchPath)) push('referenceSolution.patchPath', 'required');
    if (!isNonEmptyString(reference.patchHash)) push('referenceSolution.patchHash', 'required');
    if (!['provided', 'generated', 'missing'].includes(reference.implementationStatus)) {
      push('referenceSolution.implementationStatus', 'invalid status');
    }
  }

  const tester = challenge.changeSpecificTester;
  if (!tester || typeof tester !== 'object') {
    push('changeSpecificTester', 'required object');
  } else {
    if (!isNonEmptyString(tester.path)) push('changeSpecificTester.path', 'required');
    if (!isNonEmptyString(tester.manifestPath)) push('changeSpecificTester.manifestPath', 'required');
  }

  const tests = challenge.tests;
  if (!tests || typeof tests !== 'object') {
    push('tests', 'required object');
  } else {
    if (!isStringArray(tests.testPaths) || tests.testPaths.length === 0) push('tests.testPaths', 'non-empty string[]');
    if (!isNonEmptyString(tests.testManifest)) push('tests.testManifest', 'required');
  }

  if (!challenge.provenance || typeof challenge.provenance !== 'object') {
    push('provenance', 'required object');
  }
  if (!Array.isArray(challenge.limitations)) push('limitations', 'must be string[]');

  return issues;
}

export function assertValidChallenge(value: unknown): asserts value is Challenge {
  const issues = validateChallenge(value);
  if (issues.length > 0) {
    const summary = issues.map((issue) => `${issue.path}: ${issue.message}`).join('; ');
    throw new Error(`Challenge failed schema validation: ${summary}`);
  }
}
