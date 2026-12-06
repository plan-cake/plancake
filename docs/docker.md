# Docker System Overview

This document explains how Plancake's Docker setup is put together: the services, the images, the `make` workflow, and the CI pipelines that build and publish them.

For quick-start commands, read alongside the [root README](../README.md).

## Architecture

```
                ┌────────────┐        ┌────────────┐
   :3000  ───▶  │  frontend  │──────▶ │  backend   │  ───▶  :8000
                │  (Next.js) │        │  (Django,  │
                └────────────┘        │  Uvicorn)  │
                                      └─────┬──────┘
                                            │
                                      ┌─────▼──────┐
                                      │   redis    │
                                      └────────────┘
```

- **frontend** — Next.js dev server. Talks to the backend over the internal Docker network (`http://backend:8000`).
- **backend** — Django served via Uvicorn. Talks to Redis for live updates and the Celery broker, and to whatever PostgreSQL database is configured in `backend/.env`.
- **redis** — backs two things: the pub/sub channel used for live updates on the results page, and the Celery broker (`CELERY_BROKER_URL`).

**Not included in the Compose stack:** PostgreSQL and Celery (worker/beat).

- The database is expected to already exist — locally installed, or hosted (e.g. Supabase) — and is configured entirely through `backend/.env`. Containerizing it wasn't necessary since most contributors are already pointed at a hosted dev database.
  - **Database installed on your machine:** set `DB_HOST=host.docker.internal`, not `localhost`. Inside the container, `localhost` is the container itself. Docker Desktop (macOS/Windows) provides `host.docker.internal`, and `compose.yml` maps it with `extra_hosts` so it also works on Linux. On Linux, PostgreSQL also has to accept connections from the Docker bridge network: add the bridge address (usually `172.17.0.1`) to `listen_addresses` and add a matching `pg_hba.conf` entry.
- Celery only drives the `daily_duties` scheduled task (session/token/reset-code cleanup at midnight). It's not required for day-to-day feature work, so it's left out to keep the stack lighter. If you need it, run it natively alongside the containers (`backend/README.md` has the commands) — its broker URL already matches redis's Docker port (`redis://localhost:6379/0`), so it'll happily connect to the containerized Redis.

## Images

Each service has a single `Dockerfile` with a stage per environment, so dev and prod share the same base and dependency layers and can't drift apart:

- **`dev`**: what Compose builds (`build.target: dev`) and what CI publishes for `make up`. Its `CMD` runs the service's `start.sh`.
- **`prod`**: the production image. It's the last stage, so a plain `docker build` produces it.

Build a specific stage with `docker build --target dev ./backend` (or `./frontend`).

Base images are pinned to exact versions in the Dockerfiles (e.g. `python:3.13.x-slim`) so builds are reproducible. Dependabot keeps them patched (see [Dependabot](#dependabot)), so the Dockerfiles, not these docs, are the source of truth for the current versions.

### Backend (`backend/Dockerfile`)

Based on Python 3.13 (Debian slim). The shared `base` stage installs `requirements.txt` before copying the code, so code changes don't invalidate the dependency layer.

- **`dev`**: runs `backend/start.sh` (syncs dependencies, applies migrations, runs Uvicorn with `--reload`) as root, so `start.sh` can install new dependencies. Compose bind-mounts `./backend` over `/app` so code changes are picked up live.
- **`prod`**: runs Uvicorn as a non-root user.

### Frontend (`frontend/Dockerfile`)

Based on Node 24 (Alpine), the active Node LTS, matching CI's `formatting.yml`.

- **`dev`**: installs dependencies and runs `frontend/start.sh`, which reinstalls `node_modules` only when `package-lock.json` or `patches/` has changed, then starts `npm run dev`. It uses `npm ci`, so the lockfile on your machine is never rewritten through the bind mount. To tell whether the lockfile changed, it stores a hash of the lockfile and patches in `node_modules/.lockfile-hash` inside the `node_modules` volume.
- **`prod`**: multi-stage production build (`dependencies` → `builder` → `prod`). Uses Next.js's standalone output to keep the final image small, and runs as the built-in non-root `node` user. `NEXT_PUBLIC_*` values are passed in as build args, since they're inlined into the client bundle at build time.

### `.dockerignore`

Both `backend/` and `frontend/` have a `.dockerignore` to keep build contexts small — excluding things like `node_modules`, `.next`, virtualenvs, `__pycache__`, logs, and env files. Worth checking when adding new local-only directories so they don't bloat build context/image size.

Patterns are matched from the root of the build context, so a pattern like `.DS_Store` only excludes the file at the top level. Prefix it with `**/` (e.g. `**/.DS_Store`) to exclude it in every subdirectory too.

## `compose.yml`

- Both `backend` and `frontend` declare an `image:` (pointed at the registry) **and** a `build:` context. This means:
  - `docker compose pull` / `make up` pulls the pre-built image for the given `IMAGE_TAG`.
  - `docker compose up --build` / `make build` builds locally from source instead, ignoring the registry. Docker's layer cache is still used, so only the steps your changes affect are rerun.
- `redis` has a healthcheck (`redis-cli ping`), and `backend` waits for it to pass before starting, so the backend never starts before Redis accepts connections.
- `env_file` pulls in `backend/.env` and `frontend/.env` — the same files used for native setup.
- A few environment variables are set directly in the compose file rather than `.env`, because they depend on the container network rather than the developer's machine (e.g. `INTERNAL_API_URL=http://backend:8000`, `CELERY_BROKER_URL`, `LIVE_UPDATES_URL`).

### Named Volumes

Three named volumes are declared: `redis_data`, `node_modules`, and `next_cache`. They persist state across `make down`/`make up` cycles so you're not reinstalling `node_modules` or losing Redis data every restart, and so dangling anonymous volumes don't build up on your machine every time `make down` runs.

If you ever need to wipe all data and start fresh, remove the volumes with:

```bash
docker compose down -v
```

## `Makefile`

The `Makefile` wraps the common Compose commands so contributors don't need to remember Compose flags or env vars. Run `make help` to see the full list. A few worth calling out:

- `make up` vs `make build` — `up` pulls published images (fast, no local build); `build` builds from your working tree (needed if you've changed a Dockerfile or want to test uncommitted backend/frontend changes without publishing). If the image for your tag isn't published yet (e.g. a brand-new version branch that hasn't been pushed), `make up` falls back to building it locally.
- `IMAGE_TAG` — determines which image tag is pulled/built. On `main`, it's `latest`. On any other branch, it's derived from `frontend/package.json`'s version as `v<version>`. **This means `package.json`'s version must be kept up to date with whichever release image you want to pull** — bump it when starting work toward a new version, not just when publishing. CI enforces this on version branches (see [`publish-images.yml`](#publish-imagesyml)).
- `make migrate <migration>` — migrates the `api` app to a specific migration, e.g. `make migrate 0027` runs `python manage.py migrate api 0027`, and `make migrate zero` unapplies everything. Use this to unapply migrations before switching to an older version. Run it **before** checking out the older branch, because the older code doesn't have the newer migration files. Plain `make migrate` applies all migrations. (The backend container also runs `migrate` on every start.)
- `make makemigrations` — runs as your host user (`id -u`:`id -g`), so on Linux the new migration files in your repo aren't owned by root. On Docker Desktop (macOS/Windows), file ownership is mapped to your user automatically.
- `make shell-api` / `make shell-web` — open a shell in the running container for one-off debugging (`python manage.py shell`, inspecting `node_modules`, etc.) without needing to rebuild. These run as root, so on Linux any files you create in `/app` from these shells will be root-owned.

This is the full list current supported commands:

| Task              | Command               | Description                                                                   |
| :---------------- | :-------------------- | :---------------------------------------------------------------------------- |
| Start/Resume      | `make up`             | Pulls the latest images and starts the containers in the background           |
| Full Rebuild      | `make build`          | Rebuilds images from source (bypasses the registry) and starts the containers |
| Stop              | `make down`           | Stops and removes containers and networks                                     |
| Restart           | `make restart`        | Recreates containers without rebuilding images (applies `.env` changes)       |
| Backend Logs      | `make logs-api`       | Streams the backend Django logs                                               |
| Frontend Logs     | `make logs-web`       | Streams the frontend Next.js logs                                             |
| URLs              | `make url`            | Displays local and network URLs                                               |
| API Shell         | `make shell-api`      | Opens a shell in the backend container                                        |
| Frontend Shell    | `make shell-web`      | Opens a shell in the frontend container                                       |
| Run Migrations    | `make migrate [name]` | Runs Django migrations, or migrates `api` to `name` (e.g. `make migrate 0027`) |
| Create Migrations | `make makemigrations` | Generates new Django migrations inside the running container                  |

## CI/CD Workflows

### `publish-images.yml`

Runs on every push to `main` or a version branch (`v*.*.*`), and publishes multi-platform (`linux/amd64`, `linux/arm64`) images to GHCR. It follows Docker's recommended pattern for [distributing multi-platform builds across runners](https://docs.docker.com/build/ci/github-actions/multi-platform/#distribute-build-across-multiple-runners):

1. **`version`**: runs the version checks (below) and works out the tags, once.
2. **`build`**: builds each image for each platform as 4 parallel jobs, each on a **native** runner for its platform (`ubuntu-24.04` / `ubuntu-24.04-arm`) instead of emulating arm64 with QEMU. Each pushes its image by digest, untagged.
3. **`merge`**: for each image, combines the two platform digests into one multi-platform image and applies the tags.

Each image/platform pair has its own GitHub Actions cache, falling back to `main`'s cache on a branch's first build.

- The published images are the `dev` stages, because they're what `make up` pulls for local development. The `prod` stages aren't built in CI yet.
- The version comes from `frontend/package.json`, the same source `make up` uses. On a version branch, the workflow fails without publishing if:
  - the branch name doesn't match it (e.g. pushing to `v1.1.0` while `package.json` still says `1.0.2`), so a branch can never overwrite another version's tag, or
  - that version has already been released (it's less than or equal to `main`'s version), so a released tag can't be overwritten after the fact.
- Tags (via `docker/metadata-action`):

  | Push to                    | Tags                                  |
  | :------------------------- | :------------------------------------ |
  | Version branch (`vX.Y.Z`)  | `vX.Y.Z`                              |
  | `main` (release)           | `vX.Y.Z`, `vX.Y`, `vX`, `latest`      |

  The minor and major tags (`vX.Y`, `vX`) only move on release, so they always point at a released image rather than in-progress work on a version branch.

### `clean-up.yml`

This cleaning job runs weekly every Sunday night and also can be manually enabled. It uses `snok/container-retention-policy` to delete **untagged** images older than a week from GHCR. Every tagged image is kept, so the registry doubles as a version history you can pull from (e.g. to reproduce a bug on an old release).

Because tags move to the newest build on every push, the only builds that stay tagged are the ones released through `main`, plus the in-progress version branches:

- Each push to a version branch moves its `vX.Y.Z` tag to the new build, and the previous build becomes untagged.
- When the version branch merges, the push to `main` moves `vX.Y.Z`, `vX.Y`, `vX` and `latest` onto the `main` build. The version branch's last build becomes untagged.
- Untagged builds are deleted by this job after a week.

Things to know:

- **Released versions are frozen.** Once a version is on `main`, put follow-up fixes on a new version branch (e.g. `v1.0.3`), not the old one. `publish-images.yml` enforces this: a version branch whose version is less than or equal to `main`'s `package.json` version fails instead of publishing, so it can't move a released `vX.Y.Z` tag onto a build that never went through `main`.
- **Abandoned version branches keep their tag.** If a version branch is dropped without ever merging, delete its tag manually in the package settings.
- v3.1.0 automatically protects the per-platform children of kept multi-arch images, so deleting untagged versions doesn't break tagged ones.
- The repository must have the **Admin** role in each package's settings (Package settings → Manage Actions access), or the `GITHUB_TOKEN` can't delete anything.
- Keeping every release is only cheap if the packages are **public** (free storage, and contributors can pull without `docker login`). Private package storage counts against the org's plan.

### `merge-protect.yml`

Not Docker-specific, but lives with these workflows. It keeps `main` (and therefore the `latest` tag published by `publish-images.yml`) in sync with an actual release version, and keeps released versions frozen:

- **PRs into `main`** must come from a version branch (`vX.Y.Z`) whose name matches `frontend/package.json`'s version, and that version must be newer than `main`'s (a release is always a new version).
- **PRs into a version branch** fail if that version has already been released (it's less than or equal to `main`'s version). Put follow-up changes on a new version branch instead.

The version checks live in a local composite action, [`.github/actions/check-version`](../.github/actions/check-version/action.yml), shared with `publish-images.yml`. Its script can also be run locally from the repo root, e.g. `.github/actions/check-version/check-version.sh unreleased v1.0.2`.

For these checks to actually block merging, `check_branch` must be a **required status check** in the branch protection rules or rulesets for `main` and the version branches (`v*.*.*`). An open PR's check only re-runs when the PR changes, so a PR that passed before its target version was released can still show green. If it's merged anyway, `publish-images.yml` still refuses to publish from the released branch.

### Dependabot

`.github/dependabot.yml` opens weekly PRs for:

- **GitHub Actions**: the pinned action SHAs in the workflows, grouped into one PR.
- **Base images** in `backend/Dockerfile` and `frontend/Dockerfile`, grouped into one PR.
- **Compose images** in `compose.yml` (Redis).
- **Frontend packages** (`frontend/package.json` and `package-lock.json`): minor and patch updates grouped into one PR, and a separate PR for each major update, since those can need code changes.
- **Backend packages** (`backend/requirements.txt`): grouped the same way.

Runtime upgrades are done by hand on purpose, so Dependabot ignores:

- Node major versions: only even-numbered majors are LTS, and Dependabot can't tell them apart. `@types/node` majors are ignored too, since they should match the Node version.
- Python minor versions: 3.13 → 3.14 is effectively a major upgrade.
- Redis major versions.

When you upgrade one of these, update the matching version in the docs and in `formatting.yml` (Node).

Dependabot also ignores `vaul` entirely. It's patched with `patch-package` (`frontend/patches/`), and a patch only applies to the exact version it was made for, so update the package and regenerate the patch together by hand.

Merging a frontend package update changes `package-lock.json`, so the frontend container runs `npm ci` once on its next start (see [Frontend](#frontend-frontenddockerfile)).

#### Retarget Dependabot PRs to the current version branch

Dependabot opens its PRs against `main`, and `merge-protect.yml` fails any PR into `main` that doesn't come from a version branch. That's intended: merging into `main` re-publishes the released `vX.Y.Z` and `latest` tags, so updates have to go out with a release like any other change.

For each Dependabot PR:

1. On the PR, click **Edit** next to the title and change the base branch from `main` to the current version branch (e.g. `v1.0.4`).
2. `merge-protect.yml` re-runs automatically when the base changes. Merge once the checks pass.

The update then reaches `main` through the next release PR. Don't exempt Dependabot from `merge-protect.yml` or merge its PRs into `main` directly.

`target-branch` in `dependabot.yml` can't do this automatically: Dependabot reads its config from `main` only, so pointing it at each new version branch would itself need a release.

## Known Gaps / Follow-ups

- No Celery worker/beat service in Compose — daily cleanup task won't run unless started natively.
- No PostgreSQL service in Compose — a database must already exist and be reachable from `backend/.env`.
- CI doesn't build the `prod` stages, so a change that breaks only the production build (e.g. a file the build needs being excluded by `.dockerignore`) isn't caught. Test it locally with `docker build ./frontend` before relying on it.

These aren't blockers for local development, but should be resolved before treating the published images as production-ready.
