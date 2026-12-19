# Testing the Docker Setup

How to verify changes to the Dockerfiles, `compose.yml`, the `Makefile`, and the image workflows. The sections go from "no GitHub needed" to "needs a real push or PR". For how the setup works, see [`docker.md`](docker.md).

## 1. The Compose stack (local only)

For changes to `compose.yml`, a Dockerfile, a `start.sh`, or a `Makefile` target:

```bash
make build      # builds both images from your working tree and starts the stack
make url        # prints the local and network URLs
```

Then check:

- **Both services came up:** `curl -I localhost:3000` and `curl -I localhost:8000`. The backend only listens on `127.0.0.1`, so it isn't reachable from other devices on your network.
- **`start.sh` ran cleanly:** `make logs-web` and `make logs-api`. The frontend should say `node_modules is up to date` (or reinstall once after a lockfile/patch change), and the backend should get past `Applying database migrations...`.
- **Shells:** `make shell-web` and `make shell-api`.
- **Migrations:** `make migrate` and `make makemigrations`, against the database in `backend/.env`.
- **Redis:** `docker compose ps` should show `redis` as `(healthy)`; the backend doesn't start until it is. `docker compose exec redis redis-cli ping` checks it's reachable on the Docker network. `redis-cli -h 127.0.0.1 ping` from your machine checks the port mapping that a natively run Celery worker uses. If you also run Redis natively, port 6379 is already taken and `make up` fails to start the `redis` container. Stop the native one first.
- **`.env` changes apply:** change a value in `backend/.env` or `frontend/.env`, run `make restart`, and check it took effect. `make restart` recreates the containers, which is what picks up env changes; a plain `docker compose restart` doesn't.
- **Dependency changes:** change `frontend/package-lock.json` or a file in `frontend/patches/` and restart. `start.sh` should run `npm ci` once, and not again on the next restart.
- **Teardown:** `make down`, then `docker compose ps -a` should be empty.

To check which image tag the current branch resolves to without running anything: `make -n up`.

## 2. Pulling published images

`make up` pulls `ghcr.io/plan-cake/plancake-{backend,frontend}:<IMAGE_TAG>`. On `main` the tag is `latest`; on any other branch it's `v` + `frontend/package.json`'s version. If that tag isn't published (e.g. a version branch that hasn't been pushed yet), or the package isn't public, the pull prints `error from registry: denied` as a warning and Compose builds the image locally instead, so `make up` still works. GHCR says `denied` rather than "not found" for a tag that doesn't exist.

`make up` doesn't pull over images from `make build`: `make build` writes the tag to `.local-build` (gitignored), and `make up` skips the pull while that file matches the current tag. Fallback builds from `make up` don't write it, so they're replaced once the tag is published. Run `make pull` to delete the file and pull the published images.

To check a published image directly:

```bash
docker buildx imagetools inspect ghcr.io/plan-cake/plancake-frontend:v1.0.4
```

It should list both `linux/amd64` and `linux/arm64`.

## 3. Building the way CI does (local only)

`publish-images.yml` builds the `dev` stage of each Dockerfile for both platforms. To catch something that only breaks on the other platform, build both locally without pushing (the non-native one is emulated with QEMU, so it's slow):

```bash
docker buildx build --platform linux/amd64,linux/arm64 --target dev ./backend
docker buildx build --platform linux/amd64,linux/arm64 --target dev ./frontend
```

CI doesn't build the `prod` stages. If you change something that affects them, build them locally too: `docker build ./backend` and `docker build ./frontend`.

## 4. The workflows (needs GitHub)

- **`publish-images.yml`** pushes to the real registry on every push to `main` or a version branch. There's no dry-run mode. To re-run it without a new commit, use **Run workflow** on the Actions tab and pick the branch; the version checks still apply, so it refuses to publish from any branch other than `main` or a matching, unreleased version branch.
- **`clean-up.yml`** deletes untagged images. Manual runs (**Run workflow** on the Actions tab) are dry runs by default: they only log what would be deleted. Uncheck **Dry run** to actually delete. The weekly scheduled run always deletes, and only runs from `main`.
- **`merge-protect.yml`** only runs on pull requests. The easiest way to test the version gating is with throwaway PRs in a personal fork. The version checks can also be run locally, e.g. `.github/actions/check-version/check-version.sh unreleased v1.0.4`.

A separate sandbox org isn't needed for day-to-day changes. It's only worth setting up if you need to iterate on `publish-images.yml` itself without touching the real tags.
