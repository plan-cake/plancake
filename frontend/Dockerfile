# Frontend image, with a stage per environment:
#   dev  - what Compose builds and CI publishes for local development. Runs start.sh,
#          which syncs node_modules and runs the Next.js dev server.
#   prod - multi-stage production build using Next.js's standalone output, running as the
#          non-root "node" user. This is the default target (last stage).
#
# Build a specific stage with `docker build --target dev .`

# The exact version is pinned so builds are reproducible. Dependabot opens PRs for minor
# and patch updates (see .github/dependabot.yml); move to a new major (LTS) version
# deliberately.
FROM node:24.23.0-alpine AS base

ENV NEXT_TELEMETRY_DISABLED=1

WORKDIR /app

## INSTALL DEPENDENCIES
FROM base AS dependencies

# The patches are needed for the patch-package postinstall step
COPY package.json package-lock.json ./
COPY patches ./patches
# npm's download cache lives in a BuildKit cache mount instead of the image: it keeps
# ~200 MB of downloaded tarballs out of the image, and lets local rebuilds reuse them
RUN --mount=type=cache,target=/root/.npm npm ci

## DEVELOPMENT
FROM dependencies AS dev

# Record which lockfile and patches node_modules was installed from. start.sh computes
# the same hash and compares against this to decide whether it needs to reinstall. Keep
# the two commands identical.
RUN cat package-lock.json patches/* | sha256sum | cut -d ' ' -f 1 > node_modules/.lockfile-hash

COPY . .

EXPOSE 3000

CMD ["sh", "./start.sh"]

## BUILD
FROM base AS builder

# NEXT_PUBLIC_* variables are inlined into the client bundle at build time, so they
# must be passed in as build arguments (.env is excluded from the build context).
ARG NEXT_PUBLIC_API_URL
ARG NEXT_PUBLIC_CF_TURNSTILE_SITE_KEY
ARG NEXT_PUBLIC_FEEDBACK_FORM_URL
ARG NEXT_PUBLIC_DEBUG=false
ENV NEXT_PUBLIC_API_URL=${NEXT_PUBLIC_API_URL} \
    NEXT_PUBLIC_CF_TURNSTILE_SITE_KEY=${NEXT_PUBLIC_CF_TURNSTILE_SITE_KEY} \
    NEXT_PUBLIC_FEEDBACK_FORM_URL=${NEXT_PUBLIC_FEEDBACK_FORM_URL} \
    NEXT_PUBLIC_DEBUG=${NEXT_PUBLIC_DEBUG} \
    NEXT_STANDALONE=true

COPY --from=dependencies /app/node_modules ./node_modules
COPY . .

RUN npm run build

## PRODUCTION
FROM base AS prod

# HOSTNAME must be overridden: Docker sets it to the container ID, and the standalone
# server binds to it
ENV NODE_ENV=production \
    HOSTNAME=0.0.0.0 \
    PORT=3000

COPY --from=builder --chown=node:node /app/public ./public

# Set the correct permission for prerender cache
RUN mkdir .next && chown node:node .next

# Automatically leverage output traces to reduce image size
COPY --from=builder --chown=node:node /app/.next/standalone ./
COPY --from=builder --chown=node:node /app/.next/static ./.next/static

# Use the non-root "node" user
USER node

EXPOSE 3000

CMD ["node", "server.js"]
