# Security and sandboxing

## Threat model

The factory executes code from target repositories and, in `evaluate`, code
produced by an untrusted AI candidate. Threats considered:

1. Malicious code in the target or candidate (arbitrary command execution,
   filesystem access, network access, resource exhaustion).
2. Secret exfiltration from the factory environment to executed code.
3. Path traversal / absolute-path writes through reference patches.
4. Accidental modification or destruction of the user's repository or database.
5. Malicious repository content treated as instructions (prompt injection).

## Implemented controls

| Control | Where |
|---|---|
| Disposable copies; the target repository is never modified | `challenge-validation/pipeline.ts` (`git archive` snapshots) |
| Factory provider credentials stripped from child environments | `sandbox/index.ts` (`stripFactorySecrets`) |
| Patch policy: absolute paths, traversal, allowed scope, protected paths | `reference-solution/patch.ts` |
| Disposable-database guard (`ctf_verify*` prefix unless overridden) | `templates/verification/engine.mjs` |
| Candidate evaluation requires a sandbox or explicit `--unsafe-local` | `src/cli/main.ts` |
| Sensitive files detected by name only; values never read | `repository/secrets.ts` |
| Snapshot excludes sensitive files and records their paths | `repository/inventory.ts` |
| Hard timeouts on every child process | `utils/process.ts`, engine |
| Repository content is data, not instructions | generation prompts/templates |

## Backends

- **Docker** (when the daemon is available): `--network none`, non-root user,
  read-only workspace mount policy, per-invocation container.
- **local-restricted** (this environment): the command runs as the current user
  in a disposable directory with a hard timeout and a stripped environment.

## What is NOT verified here

- No container runtime or bubblewrap is installed, so filesystem, network and
  kernel isolation could **not** be tested. `isolationVerified` is `false`.
- Memory, CPU and PID limits are not enforced by the local backend.
- Reference implementations in this demo were executed locally under
  `--unsafe-local`, which is a documented development mode, not a security
  boundary.

The security evidence is in `evidence/security_verification_report.json`.
