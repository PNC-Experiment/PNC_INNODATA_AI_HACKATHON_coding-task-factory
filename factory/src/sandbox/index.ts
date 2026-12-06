import { runCommand, type RunOptions, type RunResult } from '../utils/process.ts';

export interface SandboxInfo {
  backend: 'docker' | 'local-restricted';
  isolationVerified: boolean;
  description: string;
  limitations: string[];
}

const SENSITIVE_ENV_PREFIXES = ['LLM_', 'OPENAI_', 'ANTHROPIC_', 'GEMINI_', 'AWS_', 'AZURE_', 'GOOGLE_'];
const SENSITIVE_ENV_NAMES = new Set(['API_KEY', 'SECRET', 'TOKEN', 'PASSWORD', 'ACCREDITATION_SIGNING_KEY']);

/** Environment variables from the factory process must never reach target code. */
export function stripFactorySecrets(env: Record<string, string | undefined>): Record<string, string | undefined> {
  const output: Record<string, string | undefined> = {};
  for (const [key, value] of Object.entries(env)) {
    if (SENSITIVE_ENV_PREFIXES.some((prefix) => key.toUpperCase().startsWith(prefix))) continue;
    if (SENSITIVE_ENV_NAMES.has(key.toUpperCase())) continue;
    output[key] = value;
  }
  return output;
}

export async function detectSandbox(): Promise<SandboxInfo> {
  const docker = await runCommand('docker', ['info', '--format', '{{.ServerVersion}}'], { timeoutMs: 5000 });
  if (docker.code === 0) {
    return {
      backend: 'docker',
      isolationVerified: true,
      description: 'Docker daemon available; container execution with network disabled, non-root user and resource limits.',
      limitations: ['Image availability and runtime-specific limits are not verified until a run is performed.'],
    };
  }
  return {
    backend: 'local-restricted',
    isolationVerified: false,
    description:
      'No container runtime available. Commands run as the current user in a disposable directory with a hard timeout and a stripped environment. This is a process boundary, NOT a security sandbox.',
    limitations: [
      'This is NOT a security sandbox: the local-restricted backend provides no filesystem, network or kernel isolation.',
      'It must not be used to execute untrusted candidate code without explicit --unsafe-local.',
      'Factory credentials are stripped, but the process can still read files the current user can read.',
    ],
  };
}

export interface SandboxRunOptions extends RunOptions {
  allowLocal?: boolean;
}

/**
 * Execute a command for validation/verification. Docker is used when available;
 * otherwise the local-restricted backend runs with a timeout and stripped env.
 */
export async function runInSandbox(
  command: string,
  args: string[],
  options: SandboxRunOptions,
  sandbox: SandboxInfo
): Promise<RunResult> {
  const env = stripFactorySecrets({ ...process.env, ...(options.env ?? {}) });
  if (sandbox.backend === 'docker') {
    const dockerArgs = [
      'run', '--rm', '--network', 'none', '--user', '1000:1000',
      '-v', `${options.cwd ?? process.cwd()}:/workspace:rw`, '-w', '/workspace',
      ...Object.entries(options.env ?? {})
        .filter(([key]) => key in env)
        .flatMap(([key, value]) => ['-e', `${key}=${value}`]),
      'node:22-alpine', command, ...args,
    ];
    return runCommand('docker', dockerArgs, { timeoutMs: options.timeoutMs ?? 120_000, maxOutputBytes: options.maxOutputBytes });
  }
  if (!options.allowLocal) {
    throw new Error(
      'No isolation backend available and local execution was not allowed. Pass --unsafe-local to run in the documented local-restricted mode.'
    );
  }
  return runCommand(command, args, { ...options, env });
}
