import path from 'node:path';
import fs from 'node:fs';
import { exists, listDir, readJsonFile, readText } from '../utils/fs.ts';

export interface GateStatus {
  id: string;
  name: string;
  specification: string;
  implementation: string[];
  tests: string[];
  evidence: string[];
  status: 'VERIFIED' | 'TESTED' | 'IMPLEMENTED' | 'PARTIAL' | 'MISSING' | 'UNVERIFIED';
  notes: string;
}

export interface GatesReport {
  generatedAt: string;
  gates: GateStatus[];
  summary: Record<string, number>;
  markdown: string;
}

const GATE_SPECS: Array<{ id: string; name: string; specification: string }> = [
  { id: 'FC1', name: 'Grounded, meaningful task', specification: 'Task references the actual repository snapshot and existing code, describes a meaningful behavioural change, and is not invented from generic prose (FINAL_PROMPT_2_1 §7.9).' },
  { id: 'FC2', name: 'Meaningful baseline failure', specification: 'Task-specific tests fail on the baseline for the intended behavioural reason, not because the environment is broken.' },
  { id: 'FC3', name: 'Reference solution passes', specification: 'The reference implementation makes all mandatory task tests pass without bypassing application behaviour or altering tests.' },
  { id: 'FC4', name: 'Regression protection', specification: 'Relevant pre-existing regression tests still pass against the reference implementation.' },
  { id: 'FC5', name: 'Test/task consistency', specification: 'Task requirements and tests agree; tests are not weaker than the stated acceptance criteria.' },
  { id: 'FC6', name: 'Distinctness', specification: 'Different challenges are meaningfully distinct under a documented comparison, not merely reworded.' },
  { id: 'FC7', name: 'Repeatability', specification: 'Repeated runs under documented conditions produce valid and reproducible validation outcomes.' },
  { id: 'FC8', name: 'Safe execution', specification: 'Generated code and tests run under a documented isolation model with timeouts and resource limits.' },
  { id: 'FC9', name: 'Traceable evidence', specification: 'Results, commands, revisions, environment and limitations are recorded in machine-readable and human-readable form.' },
];

function loadBundles(batchDir: string): Array<{ dir: string; task: any; final: any; baseline: any; reference: any; regression: any; repeatability: any }> {
  if (!exists(batchDir)) return [];
  return listDir(batchDir)
    .map((entry) => path.join(batchDir, entry))
    .filter((dir) => exists(path.join(dir, 'challenge', 'task.json')))
    .map((dir) => {
      const read = (relative: string): any => (exists(path.join(dir, relative)) ? readJsonFile(path.join(dir, relative)) : null);
      return {
        dir,
        task: read('challenge/task.json'),
        final: read('validation/final-validation-report.json'),
        baseline: read('validation/baseline-report.json'),
        reference: read('validation/reference-report.json'),
        regression: read('validation/regression-report.json'),
        repeatability: read('validation/repeatability-report.json'),
      };
    });
}

export function buildFactoryGatesReport(options: { projectRoot: string; batchDir: string }): GatesReport {
  const bundles = loadBundles(options.batchDir);
  const variation = exists(path.join(options.projectRoot, 'reports', 'challenge_variation.json'))
    ? readJsonFile<any>(path.join(options.projectRoot, 'reports', 'challenge_variation.json'))
    : null;
  const sandboxReportPath = path.join(options.projectRoot, 'evidence', 'security_verification_report.json');
  const sandboxReport = exists(sandboxReportPath) ? readJsonFile<any>(sandboxReportPath) : null;

  const gates: GateStatus[] = [];
  for (const spec of GATE_SPECS) {
    const gate: GateStatus = { ...spec, implementation: [], tests: [], evidence: [], status: 'MISSING', notes: '' };
    switch (spec.id) {
      case 'FC1': {
        gate.implementation = ['src/task-generation/generate.ts', 'src/task-generation/catalog.ts', 'src/intelligence/extract.ts'];
        gate.tests = ['tests/unit/generate.test.ts'];
        const grounded = bundles.filter((bundle) => (bundle.task?.provenance?.sourceEvidence ?? []).length > 0 && bundle.task?.repository?.baselineRevision);
        gate.evidence = grounded.map((bundle) => `${path.basename(bundle.dir)}: ${bundle.task.provenance.sourceEvidence.length} evidence refs, baseline ${String(bundle.task.repository.baselineRevision).slice(0, 12)}`);
        gate.status = grounded.length === bundles.length && bundles.length > 0 ? 'VERIFIED' : grounded.length > 0 ? 'PARTIAL' : 'MISSING';
        gate.notes = 'Groundedness is checked against the anchor file at generation time (presence of pre-change markers, absence of post-change markers).';
        break;
      }
      case 'FC2': {
        gate.implementation = ['templates/verification/engine.mjs', 'src/challenge-validation/pipeline.ts'];
        gate.tests = ['tests/integration/validation.test.ts'];
        const confirmed = bundles.filter((bundle) => bundle.baseline?.run?.status === 'BASELINE_CONFIRMED_ABSENT');
        gate.evidence = bundles.map((bundle) => `${path.basename(bundle.dir)}: ${bundle.baseline?.run?.status ?? 'NO_REPORT'}`);
        gate.status = confirmed.length === bundles.length && bundles.length > 0 ? 'VERIFIED' : confirmed.length > 0 ? 'PARTIAL' : 'MISSING';
        gate.notes = 'The tester classifies setup errors separately from genuine absence (exit 2 vs 0).';
        break;
      }
      case 'FC3': {
        gate.implementation = ['templates/verification/engine.mjs', 'src/challenge-validation/pipeline.ts'];
        gate.tests = ['tests/integration/validation.test.ts'];
        const verified = bundles.filter((bundle) => bundle.reference?.run?.status === 'UPDATED_FEATURE_VERIFIED');
        gate.evidence = bundles.map((bundle) => `${path.basename(bundle.dir)}: ${bundle.reference?.run?.status ?? 'NO_REPORT'}`);
        gate.status = verified.length === bundles.length && bundles.length > 0 ? 'VERIFIED' : verified.length > 0 ? 'PARTIAL' : 'MISSING';
        gate.notes = 'Reference patches are applied to a disposable copy of the baseline; the target repository is never modified.';
        break;
      }
      case 'FC4': {
        gate.implementation = ['templates/verification/engine.mjs'];
        gate.tests = ['tests/integration/validation.test.ts'];
        const passed = bundles.filter((bundle) => bundle.regression?.passed === true);
        gate.evidence = bundles.map((bundle) => `${path.basename(bundle.dir)}: ${bundle.regression?.detail ?? 'NO_REPORT'}`);
        gate.status = passed.length === bundles.length && bundles.length > 0 ? 'VERIFIED' : passed.length > 0 ? 'PARTIAL' : 'MISSING';
        gate.notes = 'Regression checks are HTTP-level smoke and auth checks on the target, not a full pre-existing suite (the sample baseline has none).';
        break;
      }
      case 'FC5': {
        gate.implementation = ['src/task-generation/schema.ts', 'templates/verification/engine.mjs'];
        gate.tests = ['tests/unit/schema.test.ts'];
        const consistent = bundles.filter((bundle) => {
          const checksPath = path.join(bundle.dir, 'tester', 'checks.mjs');
          if (!exists(checksPath)) return false;
          const checksText = readText(checksPath);
          const defined = new Set([...checksText.matchAll(/id:\s*'([^']+)'/g)].map((match) => match[1]));
          return (bundle.task?.acceptanceCriteria ?? []).every((criterion: any) => criterion.checkIds.length > 0 && criterion.checkIds.every((id: string) => defined.has(id)));
        });
        gate.evidence = bundles.map((bundle) => `${path.basename(bundle.dir)}: criteria mapped=${consistent.includes(bundle)}`);
        gate.status = consistent.length === bundles.length && bundles.length > 0 ? 'VERIFIED' : consistent.length > 0 ? 'PARTIAL' : 'MISSING';
        gate.notes = 'Every acceptance criterion must reference at least one check that exists in the generated tester.';
        break;
      }
      case 'FC6': {
        gate.implementation = ['src/distinctness/compare.ts'];
        gate.tests = ['tests/unit/distinctness.test.ts'];
        gate.evidence = variation ? [`reports/challenge_variation.json verdict=${variation.summary?.verdict} flaggedPairs=${variation.summary?.flaggedPairs}`] : [];
        gate.status = !variation || (variation.summary?.tasks ?? 0) < 2 ? 'UNVERIFIED' : variation.summary.verdict === 'DISTINCT' ? 'VERIFIED' : variation.summary.verdict === 'REVIEW' ? 'PARTIAL' : 'MISSING';
        gate.notes = variation ? 'Lexical similarity method; semantic comparison not claimed.' : 'Run `ctf compare` after generating at least two challenges.';
        break;
      }
      case 'FC7': {
        gate.implementation = ['src/repeatability/repeat.ts'];
        gate.tests = ['tests/integration/repeatability.test.ts'];
        const repeated = bundles.filter((bundle) => bundle.repeatability);
        const consistent = repeated.filter((bundle) => bundle.repeatability.consistent === true);
        gate.evidence = bundles.map((bundle) => `${path.basename(bundle.dir)}: ${bundle.repeatability ? `runs=${bundle.repeatability.runs} consistent=${bundle.repeatability.consistent}` : 'not run'}`);
        gate.status = consistent.length === bundles.length && bundles.length > 0 ? 'VERIFIED' : repeated.length > 0 ? 'PARTIAL' : 'MISSING';
        gate.notes = 'Validation repeatability is measured; LLM generation repeatability is not claimed.';
        break;
      }
      case 'FC8': {
        gate.implementation = ['src/sandbox/index.ts', 'docs/security-and-sandboxing.md'];
        gate.tests = ['tests/security/sandbox.test.ts'];
        gate.evidence = sandboxReport ? [JSON.stringify(sandboxReport).slice(0, 300)] : [];
        gate.status = sandboxReport?.isolationVerified ? 'VERIFIED' : sandboxReport ? 'PARTIAL' : 'UNVERIFIED';
        gate.notes = 'No container runtime is available in this environment; execution is local-restricted with a timeout and stripped credentials, which is not a security boundary.';
        break;
      }
      case 'FC9': {
        gate.implementation = ['src/challenge-validation/bundle.ts', 'src/challenge-validation/pipeline.ts'];
        gate.tests = ['tests/integration/validation.test.ts'];
        const traceable = bundles.filter((bundle) => bundle.final && exists(path.join(bundle.dir, 'bundle-manifest.json')));
        gate.evidence = bundles.map((bundle) => `${path.basename(bundle.dir)}: final=${Boolean(bundle.final)} manifest=${exists(path.join(bundle.dir, 'bundle-manifest.json'))}`);
        gate.status = traceable.length === bundles.length && bundles.length > 0 ? 'VERIFIED' : traceable.length > 0 ? 'PARTIAL' : 'MISSING';
        gate.notes = 'Machine-readable JSON plus Markdown summaries per bundle.';
        break;
      }
      default:
        break;
    }
    gates.push(gate);
  }

  const summary: Record<string, number> = {};
  for (const gate of gates) summary[gate.status] = (summary[gate.status] ?? 0) + 1;

  const markdown = [
    '# Factory Gates Report (FC1–FC9)',
    '',
    `Generated: ${new Date().toISOString()}`,
    `Challenges evaluated: ${bundles.length}`,
    '',
    '| Gate | Name | Status | Evidence |',
    '|---|---|---|---|',
    ...gates.map((gate) => `| ${gate.id} | ${gate.name} | **${gate.status}** | ${gate.evidence.join('<br>') || gate.notes} |`),
    '',
    '## Gate details',
    '',
    ...gates.flatMap((gate) => [
      `### ${gate.id} — ${gate.name}`,
      '',
      `- **Specification:** ${gate.specification}`,
      `- **Status:** ${gate.status}`,
      `- **Implementation:** ${gate.implementation.join(', ') || 'n/a'}`,
      `- **Tests:** ${gate.tests.join(', ') || 'n/a'}`,
      `- **Evidence:** ${gate.evidence.join('; ') || 'none recorded'}`,
      `- **Notes:** ${gate.notes}`,
      '',
    ]),
  ].join('\n');

  return { generatedAt: new Date().toISOString(), gates, summary, markdown };
}
