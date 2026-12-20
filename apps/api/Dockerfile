# Build from the repo root: docker build -f apps/api/Dockerfile .
FROM node:24-alpine
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
# The lockfile lists every workspace, so npm ci needs their manifests.
COPY apps/mobile/package.json apps/mobile/
RUN npm ci --omit=dev --workspace @suba/api --include-workspace-root=false
COPY packages/shared packages/shared
COPY apps/api apps/api
ENV NODE_ENV=production PORT=3000
EXPOSE 3000
USER node
WORKDIR /app/apps/api
CMD ["npx", "tsx", "src/index.ts"]
