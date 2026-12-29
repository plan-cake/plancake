# Docker

This guide has two parts:

- **[Using Docker day to day](#using-docker-day-to-day)**: for everyone working on Plancake. How to start the app, which commands to use, and what to do when something goes wrong.
- **[How it works](#how-it-works)**: for maintainers. How the images are built, published, versioned and cleaned up.

To test changes to the Docker setup itself, see [`testing-docker.md`](testing-docker.md).

# Using Docker day to day

## What runs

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

`make up` starts three containers:

- **frontend**: the Next.js dev server, at http://localhost:3000.
- **backend**: the Django API, served by Uvicorn, at http://localhost:8000.
- **redis**: used for live updates on the results page, and as Celery's message queue.

Two things are **not** included:

- **The database.** You need a PostgreSQL database already set up, either installed on your machine or hosted (e.g. Supabase). Point `backend/.env` at it.
- **Celery** (background tasks). It only runs a nightly cleanup task, so you don't need it for normal work. If you do need it, run it outside Docker using the commands in [`backend/README.md`](../backend/README.md). It connects to the Redis container automatically.

## First-time setup

1. Copy `backend/.env.example` to `backend/.env`, and `frontend/.env.example` to `frontend/.env`. These are the same files the non-Docker setup uses.
2. If your database is installed on your own machine, set `DB_HOST=host.docker.internal` in `backend/.env`. Don't use `localhost`: inside a container, `localhost` means the container itself. (Linux only: PostgreSQL must also accept connections from Docker. Add the Docker bridge address, usually `172.17.0.1`, to `listen_addresses` in `postgresql.conf`, and add a matching entry in `pg_hba.conf`.)
3. If your database is hosted, make sure `DB_HOST` has an IPv4 address. Containers can't make IPv6 connections, at least with Docker Desktop on macOS. For example, Supabase's direct connection is IPv6-only, so use its session pooler connection details instead.
4. Keep `NEXT_PUBLIC_API_URL=http://localhost:8000` in `frontend/.env`. Unlike `DB_HOST`, this one should stay `localhost`: those requests come from your browser, not from a container.
5. Run `make up`.

The first `make up` may take a few minutes. See [Troubleshooting](#troubleshooting) if it prints `denied`.

## Commands

Run `make help` to see these in your terminal.

| Command               | What it does                                                                                          |
| :-------------------- | :---------------------------------------------------------------------------------------------------- |
| `make up`             | Downloads the images for this version and starts everything in the background                         |
| `make pull`           | Like `make up`, but replaces images from `make build` with the published ones                         |
| `make build`          | Builds the images from your local files instead of downloading them, then starts them                 |
| `make down`           | Stops and removes the containers                                                                      |
| `make restart`        | Recreates the containers without rebuilding (use after changing a `.env` file)                        |
| `make logs-api`       | Shows the backend logs as they happen (`Ctrl+C` to exit)                                              |
| `make logs-web`       | Shows the frontend logs as they happen (`Ctrl+C` to exit)                                             |
| `make url`            | Prints the local URL, and the network URL for testing on other devices                                |
| `make shell-api`      | Opens a terminal inside the backend container (`exit` to leave)                                       |
| `make shell-web`      | Opens a terminal inside the frontend container (`exit` to leave)                                      |
| `make migrate [name]` | Applies Django migrations, or moves to a specific one (see [Switching versions](#switching-versions)) |
| `make makemigrations` | Creates new Django migration files                                                                    |

## When you need to restart or rebuild

Your `backend/` and `frontend/` folders are shared with the containers (a "bind mount"). The containers see your files directly, so most changes apply as soon as you save.

| You changed                                         | What to run    | Why                                                             |
| :-------------------------------------------------- | :------------- | :-------------------------------------------------------------- |
| Source code                                         | Nothing        | The frontend hot-reloads, and the backend auto-restarts         |
| A `.env` file                                       | `make restart` | Environment variables are only read when a container is created |
| `frontend/package-lock.json` or `frontend/patches/` | `make restart` | The frontend reinstalls its packages once on startup            |
| `backend/requirements.txt`                          | `make restart` | The backend installs new packages on every startup              |
| A migration file                                    | `make migrate` | The backend also applies migrations on every startup            |
| A `Dockerfile`                                      | `make build`   | Only Dockerfile changes need a new image                        |

The frontend's `node_modules` and `.next` folders are not shared. They live in Docker volumes (storage that Docker manages), because the container needs Linux versions of the packages, not your computer's. See [Named volumes](#named-volumes).

## Switching versions

`make up` downloads images tagged with a version (the "image tag"). The tag comes from the `version` field in `frontend/package.json`:

- On a version branch (e.g. `v1.0.4`), `frontend/package.json` should say `1.0.4`, and `make up` downloads the `v1.0.4` images.
- On `main`, `make up` downloads the `latest` images.

When you start a new version branch, update the version in `frontend/package.json` and `frontend/package-lock.json` straight away. CI checks that they match the branch name.

**Moving to an older version with fewer migrations:** undo the newer migrations first, while you're still on the newer branch, because the older branch doesn't have those migration files. For example, `make migrate 0027` rolls the database back to migration `0027`, then you can check out the older branch. (`make migrate zero` undoes all migrations.)

## Troubleshooting

**`make up` prints `error from registry: denied`.**
This is a warning, not a failure. The images for this version haven't been published yet, so Docker builds them on your machine instead. That takes a few minutes the first time.

**`make up` prints "The environment didn't start".**
Usually the backend couldn't reach the database, so its startup migrations failed. The backend logs printed below the message show the error. Check the `DB_*` values in `backend/.env` (see [First-time setup](#first-time-setup)), then run `make restart`.

**The `redis` container won't start ("port is already allocated" or "address already in use").**
Redis is already running directly on your computer and using port 6379. Stop it, e.g. `brew services stop redis` on macOS, and run `make up` again.

**Live updates don't work on my phone or another device.**
This is a known limitation. Live updates connect to `localhost:8000`, which only works on the computer running Docker. Everything else works from the network URL that `make url` prints.

**I want to start completely fresh.**
`docker compose down -v` removes the containers and their volumes (the installed packages, the Next.js cache and Redis data). The next `make up` reinstalls everything.

**Files created inside a container are owned by `root` (Linux only).**
`make shell-api` and `make shell-web` run as root, so files you create in `/app` from there are owned by root. `make makemigrations` already runs as your user to avoid this. On macOS and Windows, Docker Desktop handles file ownership for you.

# How it works

## Images

Each service has one `Dockerfile` with a section ("stage") for each environment. Dev and prod share their first steps, so they can't drift apart.

- **`dev`**: what `make up` and `make build` use, and what CI publishes. It runs the service's `start.sh` when the container starts.
- **`prod`**: for production. It's the last stage, so a plain `docker build ./backend` (or `./frontend`) builds it. To build `dev` instead, use `docker build --target dev ./backend`.

Base images (Python, Node) are pinned to exact versions in the Dockerfiles, so every build uses the same ones. Dependabot keeps them updated (see [Dependabot](#dependabot)).

### Backend (`backend/Dockerfile`)

Python 3.13, on Debian slim.

- Python packages are installed before the code is copied in. Docker caches each step, so a code change doesn't reinstall the packages.
- **`dev`** runs `backend/start.sh`, which installs any new packages, applies migrations, and starts Uvicorn with auto-reload. It runs as root so it can install packages.
- **`prod`** runs Uvicorn as a non-root user.

### Frontend (`frontend/Dockerfile`)

Node 24 (the current long-term support version), on Alpine. CI's `formatting.yml` uses the same version.

- **`dependencies`** stage (shared by `dev` and `prod`): runs `npm ci`. npm's download cache is kept outside the image (a BuildKit cache mount), which keeps the image smaller and makes local rebuilds faster.
- **`dev`** runs `frontend/start.sh`, which:
  - reinstalls packages only if `frontend/package-lock.json` or `frontend/patches/` changed since the last install. It saves a fingerprint (hash) of those files in `/app/node_modules/.lockfile-hash` (inside the `node_modules` volume) to tell.
  - uses `npm ci`, which never edits `frontend/package-lock.json`, so your copy of the lockfile is never changed by the container.
  - then starts `npm run dev`.
- **`prod`** builds the app with Next.js's "standalone" output, which keeps only the files the server needs, and runs as the non-root `node` user. `NEXT_PUBLIC_*` variables must be passed as build arguments, because Next.js bakes them into the browser code at build time.

### `.dockerignore`

Each service has a `.dockerignore`, listing files that should never be copied into an image: `node_modules`, `.next`, virtual environments, `__pycache__`, logs, `.env` files and so on. Add new local-only folders to it.

Patterns only match at the top level by default. `.DS_Store` excludes only `./.DS_Store`; use `**/.DS_Store` to exclude it in every folder.

## `compose.yml`

- **Download or build.** `backend` and `frontend` each list both an `image:` (where to download from) and a `build:` section (how to build locally). `make up` tries to download. If the image isn't published or isn't public, the registry answers `denied` and Compose builds it locally instead. `make build` always builds locally. Docker reuses cached steps, so only the steps your changes affect are rerun.
- **Startup order.** `redis` has a healthcheck (`redis-cli ping`). `backend` waits until it passes, so the backend never starts before Redis is ready. `backend` has a healthcheck too, which passes once Uvicorn accepts connections (only after the migrations succeed). `make up`, `make build` and `make restart` use `docker compose up --wait`, so they fail and print the backend logs if it doesn't get there.
- **Redis port.** Redis is also available on `127.0.0.1:6379` (your machine only), so a Celery worker running outside Docker can use it.
- **Source code.** `./backend` and `./frontend` are mounted over `/app` in their containers. The Dockerfiles also copy the code into the image, but that copy is only used when an image runs without Compose.
- **Environment variables.** `env_file` loads `backend/.env` and `frontend/.env`. Variables that depend on Docker's internal network are set in `compose.yml` itself: `INTERNAL_API_URL=http://backend:8000`, `CELERY_BROKER_URL` and `LIVE_UPDATES_URL`. They appear commented out in the `.env.example` files, with their defaults outside Docker.
- **Database on your machine.** `extra_hosts` makes `host.docker.internal` work on Linux too. Docker Desktop already provides it on macOS and Windows.

### Named volumes

A volume is storage that Docker manages, separate from your project folder. Compose declares three named volumes:

| Volume         | Holds                                              |
| :------------- | :------------------------------------------------- |
| `node_modules` | The frontend's installed packages (Linux versions) |
| `next_cache`   | The frontend's `.next` build cache                 |
| `redis_data`   | Redis's data                                       |

They're named, rather than left for Docker to create anonymously, for two reasons:

- **They survive `make down` and `make up`.** You don't reinstall `node_modules`, rebuild the Next.js cache or lose Redis data every time you restart.
- **They don't pile up.** Docker creates a new anonymous volume each time a container is recreated, and the old ones are left behind, taking up disk space. A named volume is reused instead.

To wipe them and start fresh, run `docker compose down -v`. The next `make up` reinstalls everything.

## Versions and releases

`frontend/package.json`'s `version` is the single source of truth for the app version. Version branches are named after it (`v1.0.4` has version `1.0.4`), and both `make up` and CI read it.

The rules:

1. **A version branch must match `frontend/package.json`.** Otherwise CI would publish images under the wrong version.
2. **Released versions are frozen.** A version is released once it's merged into `main`. After that, put fixes on a new version branch (e.g. `v1.0.5`), never the released one.
3. **Only version branches can merge into `main`,** and only with a version newer than `main`'s.

Two workflows enforce these rules. They share the same checks, in [`.github/actions/check-version`](../.github/actions/check-version/action.yml):

- **`merge-protect.yml`** runs on pull requests and fails PRs that break the rules. To actually block merging, `check_branch` must be a required status check in the branch protection rules for `main` and `v*.*.*`. A PR's check only re-runs when the PR changes, so a PR that passed before its target version was released can still show green.
- **`publish-images.yml`** refuses to publish from a branch that breaks the rules, so a released image can't be overwritten even if such a PR is merged.

You can run the checks locally from the repo root:

```bash
.github/actions/check-version/check-version.sh matches v1.0.4     # does package.json say 1.0.4?
.github/actions/check-version/check-version.sh unreleased v1.0.4  # is v1.0.4 still unreleased?
```

## Publishing images (`publish-images.yml`)

Runs on every push to `main` or a version branch, and publishes the `dev` images to GitHub's container registry (GHCR) at `ghcr.io/plan-cake/plancake-backend` and `plancake-frontend`. The `prod` stages aren't built or published by CI yet.

| Push to                   | Tags published                   |
| :------------------------ | :------------------------------- |
| Version branch (`vX.Y.Z`) | `vX.Y.Z`                         |
| `main` (a release)        | `vX.Y.Z`, `vX.Y`, `vX`, `latest` |

`vX.Y`, `vX` and `latest` only move on release, so they always point at released code.

Each image is built for both Intel/AMD (`linux/amd64`) and ARM (`linux/arm64`, e.g. Apple Silicon) computers, following [Docker's recommended setup](https://docs.docker.com/build/ci/github-actions/multi-platform/#distribute-build-across-multiple-runners):

1. **`version`** runs the version checks and works out the tags.
2. **`build`** builds each image on a GitHub runner of the matching chip type (4 jobs in parallel), which is much faster than emulating ARM. Each job uploads its image without a tag.
3. **`merge`** combines the two builds of each image into one multi-platform image and adds the tags.

Builds are cached per branch, and a branch's first build falls back to `main`'s cache.

Security: the workflow can only read the repository by default. Only the `build` and `merge` jobs can write to the registry. Every workflow also sets `persist-credentials: false` on checkout, so the access token isn't left on disk for later steps.

To re-publish without a new commit, open the Actions tab, select **Build and Publish Docker Images**, and click **Run workflow** on the branch.

## Registry clean-up (`clean-up.yml`)

Runs weekly (Sunday 00:00 UTC) and can also be run by hand. Manual runs are dry runs by default: they only log what would be deleted, unless you uncheck **Dry run**. It deletes **untagged** images older than a week. Tagged images are kept forever, so every release stays available, e.g. to reproduce an old bug.

How builds become untagged:

- Each push to a version branch moves its `vX.Y.Z` tag to the new build. The previous build loses its tag.
- When a version is released, `main`'s build takes over the `vX.Y.Z` tag, so the version branch's last build loses it.

So what stays is one image per release, plus one per version branch still in progress. A version branch that is abandoned without merging keeps its tag; delete that by hand in the package settings.

Setup requirements, in each package's settings on GitHub:

- **Manage Actions access:** give the repository the **Admin** role, or the clean-up job can't delete anything.
- **Visibility: public.** Public packages are stored for free, and contributors can download them without logging in. With private packages, every `make up` gets `denied` and builds locally.

## Dependabot

`.github/dependabot.yml` opens weekly update PRs for:

| What                                          | How it's grouped                                                |
| :-------------------------------------------- | :-------------------------------------------------------------- |
| GitHub Actions used by the workflows          | One PR                                                          |
| Base images in the Dockerfiles                | One PR                                                          |
| Redis in `compose.yml`                        | One PR                                                          |
| Frontend packages (`frontend/package.json`)   | Minor and patch updates in one PR; each major update separately |
| Backend packages (`backend/requirements.txt`) | Same as frontend                                                |

Some upgrades are left to be done by hand on purpose:

- **Node major versions** (Dependabot can't tell long-term support versions apart), and with them **`@types/node`** major versions.
- **Python minor versions** (3.13 → 3.14 can break things like a major version would).
- **Redis major versions.**
- **`vaul`**, which has a patch in `frontend/patches/` that only works on the exact version it was written for. Update the package and its patch together.

When you upgrade Node or Python, also update the version mentioned in this guide and, for Node, in `formatting.yml`.

### Merging a Dependabot PR

Dependabot always opens PRs against `main`, which `merge-protect.yml` rejects, because changes only reach `main` through a release. For each Dependabot PR:

1. Click **Edit** next to the PR title, and change the base branch from `main` to the current version branch (e.g. `v1.0.4`).
2. The checks re-run automatically. Merge once they pass.

The update then reaches `main` with the next release. (Dependabot's `target-branch` setting can't do this for you: Dependabot only reads its config from `main`, so changing the target for each new version branch would itself need a release.)

## Known gaps

- **No Celery in Compose.** The nightly cleanup task only runs if you start Celery yourself.
- **No database in Compose.** A PostgreSQL database must already exist.
- **CI doesn't build the `prod` images.** A change that only breaks the production build isn't caught. Check with `docker build ./frontend` and `docker build ./backend` before relying on them.
- **Live updates don't work from other devices.** The browser connects to live updates at `NEXT_PUBLIC_API_URL` (`http://localhost:8000`) directly, instead of through the frontend's `/api` route, and the backend only listens on your machine.

None of these block local development, but they should be fixed before using these images in production.
