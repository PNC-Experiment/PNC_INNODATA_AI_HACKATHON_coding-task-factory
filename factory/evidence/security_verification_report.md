# Security verification report

Isolation verified: **False**

Sandbox: No container runtime available. Commands run as the current user in a disposable directory with a hard timeout and a stripped environment. This is a process boundary, NOT a security sandbox.

## Implemented controls

- Factory provider credentials (LLM_*, OPENAI_*, ANTHROPIC_*, GEMINI_*, AWS_*, AZURE_*, GOOGLE_* and API_KEY/SECRET/TOKEN/PASSWORD names) are stripped from environments handed to executed code.
- Reference patches are validated for absolute paths, path traversal, allowed scope and protected paths before application.
- Baseline and reference copies are disposable, created from `git archive` of the recorded revision; the user's target repository is never modified.
- The tester refuses a non-disposable database name unless --allow-non-disposable-db is explicitly passed.
- Evaluating untrusted candidate code requires a real sandbox or an explicit --unsafe-local acknowledgement.
- Sensitive files are detected by file name only; their values are never read, copied into snapshots, logs or generated bundles.

## Tested controls

- tests/security/sandbox.test.ts: credentials absent from a real child process while target runtime variables survive.
- tests/security/sandbox.test.ts: local execution refused when allow-local is not set.
- tests/security/sandbox.test.ts: sandbox detection reports isolationVerified=false for the local backend.
- tests/unit/patch.test.ts: patch policy rejects protected paths, out-of-scope paths and traversal.

## Unverified controls

- Filesystem, network and kernel isolation were not tested because no container runtime or bubblewrap is installed.
- Memory, CPU and PID limits are not enforced by the local-restricted backend.
- The reference implementations were executed locally in this demo with --unsafe-local; this is a documented development mode, not a security boundary.
