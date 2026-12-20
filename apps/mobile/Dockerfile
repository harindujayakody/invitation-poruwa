# The web app for suba.lk. Build from the repo root: docker build -f apps/mobile/Dockerfile .
FROM node:24-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/mobile/package.json apps/mobile/
# The lockfile lists every workspace, so npm ci needs their manifests.
COPY apps/api/package.json apps/api/
RUN npm ci --workspace suba-mobile --include-workspace-root=false
COPY packages/shared packages/shared
COPY apps/mobile apps/mobile
# Expo bakes EXPO_PUBLIC_ values into the bundle at build time.
ARG EXPO_PUBLIC_API_URL=https://api.suba.lk
ENV EXPO_PUBLIC_API_URL=$EXPO_PUBLIC_API_URL
# Optional: Google Analytics for the web (the Firebase web app's config JSON), and the deep-link proofs.
ARG EXPO_PUBLIC_FIREBASE_CONFIG=
ENV EXPO_PUBLIC_FIREBASE_CONFIG=$EXPO_PUBLIC_FIREBASE_CONFIG
ARG ANDROID_CERT_SHA256=
ARG APPLE_TEAM_ID=
WORKDIR /app/apps/mobile
RUN npx expo export -p web --output-dir /app/dist && \
    ANDROID_CERT_SHA256=$ANDROID_CERT_SHA256 APPLE_TEAM_ID=$APPLE_TEAM_ID node scripts/well-known.mjs /app/dist

FROM nginx:1.27-alpine
COPY apps/mobile/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
