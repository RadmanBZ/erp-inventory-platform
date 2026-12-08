# syntax=docker/dockerfile:1.7
# Build from the repository root:  docker build -f apps/api/Dockerfile -t rayza-api .
FROM node:22-alpine AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH
RUN corepack enable
WORKDIR /repo

FROM base AS build
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile --filter @rayza/api... 
COPY packages/shared packages/shared
COPY apps/api apps/api
RUN pnpm --filter @rayza/shared build && pnpm --filter @rayza/api build \
 && pnpm --filter @rayza/api deploy --legacy --prod /out \
 && cp -r apps/api/dist apps/api/prisma apps/api/prisma.config.ts /out/

# Runs `prisma migrate deploy` (used by docker compose before the API starts).
FROM build AS migrate
WORKDIR /repo/apps/api
CMD ["pnpm", "db:migrate"]

FROM node:22-alpine AS runtime
ENV NODE_ENV=production PORT=4000
WORKDIR /app
COPY --from=build --chown=node:node /out ./
USER node
EXPOSE 4000
HEALTHCHECK --interval=15s --timeout=3s --retries=5 CMD wget -qO- http://127.0.0.1:4000/health/live || exit 1
CMD ["node", "dist/main.js"]
