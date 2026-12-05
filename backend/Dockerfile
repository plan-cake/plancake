# Backend image, with a stage per environment:
#   dev  - what Compose builds and CI publishes for local development. Runs start.sh,
#          which syncs dependencies, applies migrations, and runs Uvicorn with --reload.
#   prod - runs Uvicorn as a non-root user. This is the default target (last stage).
#
# Build a specific stage with `docker build --target dev .`

# The exact version is pinned so builds are reproducible. Dependabot opens PRs for patch
# updates (see .github/dependabot.yml); bump the minor version deliberately.
FROM python:3.13.18-slim AS base

# Prevent Python from writing pyc files and buffering stdout, and keep pip quiet and
# cache-free since the image is rebuilt from scratch anyway
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

WORKDIR /app

# Install dependencies before copying the code, so code changes don't invalidate the
# (slow) dependency layer
COPY requirements.txt .
RUN pip install -r requirements.txt

COPY . .

EXPOSE 8000

## DEVELOPMENT
FROM base AS dev

# Dev runs as root so start.sh can install new dependencies into the system site-packages
ENV PIP_ROOT_USER_ACTION=ignore

CMD ["sh", "./start.sh"]

## PRODUCTION
FROM base AS prod

# Create a non-root user and switch to it
RUN addgroup --system appgroup && adduser --system --ingroup appgroup appuser
USER appuser

CMD ["uvicorn", "api.asgi:application", "--host", "0.0.0.0", "--port", "8000"]
