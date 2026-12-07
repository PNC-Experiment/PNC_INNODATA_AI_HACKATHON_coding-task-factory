FROM node:22-bookworm

ENV DEBIAN_FRONTEND=noninteractive
RUN apt-get update && apt-get install -y --no-install-recommends git ca-certificates && rm -rf /var/lib/apt/lists/*
RUN npm install -g pnpm@10.12.1 --no-audit --no-fund

WORKDIR /repo
COPY baseline-zod-v4.6.7.tar.gz /tmp/zod.tar.gz
RUN tar -xzf /tmp/zod.tar.gz -C /repo --strip-components=1 && rm /tmp/zod.tar.gz \
    && printf "packages:\n  - 'packages/*'\n" > pnpm-workspace.yaml \
    && pnpm install --ignore-scripts --no-frozen-lockfile --config.package-manager-strict=false \
    && git init -q && git add -A \
    && git -c user.email=harbor@example.invalid -c user.name=Harbor commit -qm "zod v4.6.7 b500a2ee95134f81d74da7911d7378dd2853d042"

WORKDIR /repo
