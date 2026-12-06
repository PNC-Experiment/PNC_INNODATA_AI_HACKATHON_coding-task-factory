# Environment Blocker (Docker and Harbor)

## Observed on the execution host

- `docker` binary may be absent; `docker info` fails because `/var/run/docker.sock` does not exist.
- PID 1 is not systemd (`systemctl` cannot connect to the bus).
- `unshare -Ur true` returns `Operation not permitted`.
- `/proc/self/status` reports `CapEff: 0000000000000000` even for uid 0. The container has no effective capabilities, so a Docker daemon cannot be started, even as root.
- Even root cannot create `/repo`, `/tests`, `/logs` at the filesystem root of this host.
- Harbor 0.25.0 requires Python >=3.12; this host has Python 3.11.2. Harbor CLI is not installed.
- Network access to GitHub, npm and PyPI works.

## Consequence

Harbor NOP and Oracle runs cannot be executed. No Docker image was built and no Harbor trial was run. Local Vitest-based verification was performed instead and is labelled as local analogue evidence only.

## Exact commands that failed

```
docker info
# Cannot connect to the Docker daemon at unix:///var/run/docker.sock. Is the docker daemon running?

unshare -Ur true
# unshare: unshare failed: Operation not permitted

id
# uid=0(root) ... but CapEff=0
```

## To complete FC7-FC9 on a capable host

1. Install and start Docker (or Docker Desktop) with a working `/var/run/docker.sock`.
2. Install Python 3.12+ and `pip install harbor==0.25.0` (or the exact event-provided 0.25.x build).
3. From `HACKATHON_FINAL/`, run for each task:
   `harbor run -p tasks/<TASK_ID> -a nop -k 1 -o out/<TASK_ID>-nop --no-delete -y`
   `harbor run -p tasks/<TASK_ID> -a oracle -k 1 -o out/<TASK_ID>-oracle --no-delete -y`
4. Accept a task only if NOP reward is 0.0 and Oracle reward is 1.0.
