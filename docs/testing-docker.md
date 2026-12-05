# Testing the Docker Setup Locally

This walks through verifying changes to the Docker/Compose/Makefile setup, in order of how much you actually need to touch GitHub to do it.

> **Current state:** nothing has been published to `ghcr.io/plan-cake` yet — no PR has merged into `main` or a version branch, so `publish-images.yml` has never run. That means `make up` (which pulls from the registry) has nothing to pull right now. `make build` (builds from local source, ignores the registry) is the only way to run the stack until a first image exists.

## 1. Compose stack (no GitHub involved)

For anything in `docker-compose.yml`, the Dockerfiles, `start.sh`, or the `Makefile` targets, this is the whole loop:

```bash
make build      # rebuilds from source, ignores the registry — works today
make url        # prints local + network URLs
```

Then exercise it:

- `curl localhost:3000` / `curl localhost:8000` — confirm both services actually came up.
- `make shell-api` / `make shell-web` — open a shell in each container.
- `make logs-api` / `make logs-web` — check `start.sh` ran cleanly (dependency install, migrations) and didn't just silently continue past a failure.
- `make migrate` / `make makemigrations` — exercises the backend against whatever DB is configured in `backend/.env`.
- `docker compose exec redis redis-cli ping` — confirms redis is reachable on the internal network; `redis-cli -h 127.0.0.1 ping` from the host confirms the port binding still works for a natively-run Celery worker.
- Change a value in `.env`, run `make restart`, then re-check the above — confirms `.env` changes take effect without a full rebuild.
- `make down` — confirms teardown is clean (`docker compose ps` should be empty after).

`make up` and `make -n up` (dry-run) will still show you what `IMAGE_TAG` resolves to for the current branch, but don't expect the actual pull to succeed until something has been published.

None of this touches GHCR or GitHub Actions — it's the fastest loop and covers the large majority of what changes day to day.

## 2. Building the way CI does (still no GitHub)

`publish-images.yml` builds with specific Dockerfiles/contexts/platforms. You can reproduce that build locally, without pushing, to catch CI-specific breakage (e.g. something that only fails on one platform; CI builds each platform on a native runner, and locally `buildx` emulates the other one with QEMU):

```bash
docker buildx build --platform linux/amd64,linux/arm64 \
  --target dev ./backend

docker buildx build --platform linux/amd64,linux/arm64 \
  --target dev ./frontend
```

(Swap in whichever Dockerfile the workflow currently references for each image — check `.github/workflows/publish-images.yml` if that's changed since this was written.)

## 3. The GitHub Actions workflows themselves

Three workflows are harder to test locally because they either push to the real registry or need a real pull request:

- **`publish-images.yml`** — pushes to `ghcr.io/plan-cake/...` on every push to `main`/`v*.*.*`. No dry-run mode; it always pushes for real.
- **`clean-up.yml`** — deletes images from `ghcr.io/plan-cake/...`. Destructive by design, though it does support `dry-run: true`.
- **`merge-protect.yml`** — only runs on `pull_request` events, so it needs an actual PR to trigger.

### Is a sandbox (separate org/repo) necessary?

**Not for #1 and #2 above** — Compose, the Makefile, and Dockerfile changes are fully testable locally with no GitHub involvement at all.

**For the three CI workflows, it depends on whether real published images/tags exist yet to put at risk:**

- Right now, since nothing has been published, the first real run of `publish-images.yml` (e.g. via the first merge to a version branch) doesn't risk overwriting anything — there's no existing tag to clobber. A sandbox mainly earns its cost *after* real release tags exist and something (a deployment, a rollback plan) depends on them — that's when testing further changes to `publish-images.yml` against the real `plan-cake` registry risks breaking something in use.
- **`clean-up.yml`** rarely needs a sandbox even once images exist — `workflow_dispatch` it directly with `dry-run: true` against the real repo. It logs exactly what it would delete without touching anything, which is enough to validate retention/tag-filtering logic (e.g. confirming `skip-tags` actually excludes release tags) before ever flipping `dry-run` back to `false`.
- **`merge-protect.yml`** is easiest to test in a personal fork regardless of registry state — open real PRs there against a `main`-equivalent branch to exercise the branch-name/version-match gating, rather than opening throwaway PRs on the real repo.

So: not required infrastructure to maintain long-term. It's a one-off tool worth spinning up once there's a real published tag you don't want to risk breaking, mainly for iterating on `publish-images.yml`.
