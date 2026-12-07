# Environment Blocker: Docker Containers

## Observed on the execution host

- The Docker binary is installed. The daemon can be started manually with
  `dockerd --storage-driver=vfs --iptables=false --bridge=none`.
- Container creation still fails:

  ```
  failed to register layer ... Error creating mount namespace before pivot: operation not permitted
  ```

- `unshare -Ur true` returns `Operation not permitted`.
- `/proc/self/status` reports `CapEff: 0000000000000000`; the environment has no effective
  capabilities, so namespaces cannot be created even as root.
- `docker run hello-world` cannot complete.
- Harbor 0.25.0 itself is installed in a Python 3.12 virtual environment and `harbor lint` passes on
  all five tasks. The blocker is the container runtime, not Harbor or the task packages.

## Consequence

Real Harbor NOP/Oracle trials cannot run on this development host. The committed local evidence runs
the shipped `tests/test.sh` against a fresh baseline with Harbor's `/repo`, `/tests`, `/logs` and
`/solution` contract and labels it `PASS (local contract)`. It is not claimed as a Docker run.
GitHub Actions provides the Docker-capable runner for real Harbor evidence.

## Reproduction

```bash
docker info
unshare -Ur true
grep CapEff /proc/self/status
docker run --rm hello-world
```

## Real Harbor path

The repository includes `.github/workflows/harbor.yml`. On a push to `main` it:

1. discovers every directory under `tasks/` with a `task.toml`;
2. runs `harbor run -p tasks/<TASK> -a nop -k 1 -o out/<TASK>-nop --no-delete -y`;
3. runs the Oracle trial with `-a oracle`;
4. asserts NOP `0.0` and Oracle `1.0`;
5. uploads the trial logs and verifier output as artifacts;
6. commits the summary and verifier logs to `evidence/harbor-ci/` and refreshes the reports.

For a manual Docker-capable host:

```bash
TASK=tasks/ZOD-467-001-number-clamp
harbor run -p "$TASK" -a nop -k 1 -o out/nop --no-delete -y
harbor run -p "$TASK" -a oracle -k 1 -o out/oracle --no-delete -y
```

Accept a task only when the NOP reward is `0.0` and the Oracle reward is `1.0`.
