
.PHONY: help up pull build down restart logs-api logs-web shell-api shell-web migrate makemigrations url

# Determine the Docker image tag based on the current Git branch. If the branch is not
# "main", use the version from the frontend package.json to identify the Docker image.
# Otherwise, default to latest.
CURRENT_BRANCH := $(shell git rev-parse --abbrev-ref HEAD)
IMAGE_TAG := latest
ifneq ($(CURRENT_BRANCH),main)
  # Get the version from the frontend package.json for identifying the Docker image.
  # Read with sed rather than node so it works without Node installed (or when nvm
  # isn't loaded, as in non-interactive shells).
  PKG_VERSION := $(shell sed -n 's/.*"version": *"\([^"]*\)".*/\1/p' frontend/package.json | head -n 1)
  ifeq ($(PKG_VERSION),)
    $(error Could not read "version" from frontend/package.json)
  endif
  IMAGE_TAG := v$(PKG_VERSION)
endif

# Allow `make migrate <migration>` (e.g. `make migrate 0027`). The extra word is captured
# as the target migration and turned into a no-op target so make doesn't try to build it.
ifeq (migrate,$(firstword $(MAKECMDGOALS)))
  MIGRATION := $(word 2,$(MAKECMDGOALS))
  ifneq ($(MIGRATION),)
    $(eval $(MIGRATION):;@:)
  endif
endif

# Prints the network URL(s). Uses node if it's installed; the app itself runs in Docker,
# so node on the host is optional.
NETWORK_URL := $$(command -v node >/dev/null 2>&1 && node scripts/print-ip.js || echo "(install Node to print the network URL)")

# Your host user and group IDs. Commands that write files into the bind-mounted source
# tree run as this user, so the files aren't owned by root on Linux hosts.
HOST_USER := $(shell id -u):$(shell id -g)

# Starts the containers and waits until they're running and the backend is healthy (see
# its healthcheck in compose.yml). If that fails, e.g. the backend can't reach the
# database, prints the backend's recent logs so the error isn't hidden.
START := docker compose up -d --wait || { \
	  echo ""; \
	  echo "The environment didn't start. Last backend logs (run 'make logs-web' for the frontend):"; \
	  docker compose logs --no-log-prefix --tail 30 backend; \
	  exit 1; \
	}

# --- COMMANDS ---

help:
	@echo "Usage: make <target>"
	@echo ""
	@echo "Targets:"
	@echo "  up                Pulls the images for this version and starts the environment in the background."
	@echo "                    Falls back to a local build if the image isn't published, and keeps images from 'make build'."
	@echo "  pull              Like up, but replaces images from 'make build' with the published ones."
	@echo "  build             Rebuilds the images from your working tree (bypasses the registry) and starts the environment."
	@echo "  down              Stops the environment completely and removes the connected containers and networks."
	@echo "  restart           Recreates the containers without rebuilding the images. Use this to apply .env changes."
	@echo "  logs-api          Stream the Django backend logs."
	@echo "  logs-web          Stream the Next.js frontend logs."
	@echo "  url               Print the local and network URLs."
	@echo "  shell-api         Open a terminal inside the backend container."
	@echo "  shell-web         Open a terminal inside the frontend container."
	@echo "  migrate [target]  Run Django migrations inside the running container."
	@echo "                    Pass a migration to migrate the api app to it, e.g. 'make migrate 0027' or 'make migrate zero'."
	@echo "  makemigrations    Generate new Django migrations inside the running container."

# Pulls the image from the registry and starts the containers in the background. If the
# image for this tag isn't published (e.g. a new version branch that hasn't been pushed),
# Compose builds it locally from the `build:` section instead. Skips the pull if
# `make build` built this tag (recorded in .local-build), so it isn't overwritten.
up:
	@if [ "$$(cat .local-build 2>/dev/null)" = "$(IMAGE_TAG)" ]; then \
	  echo "Using your local build. Run 'make pull' to use the published images."; \
	else \
	  IMAGE_TAG=$(IMAGE_TAG) docker compose pull --ignore-pull-failures; \
	fi
	@IMAGE_TAG=$(IMAGE_TAG) $(START)
	@echo ""
	@echo "Using image tag $(IMAGE_TAG)"
	@$(MAKE) --no-print-directory url

# Pulls every image, replacing any from `make build`, then starts the containers.
pull:
	@rm -f .local-build
	@$(MAKE) --no-print-directory up

# Rebuilds the images from your working tree instead of pulling them. Docker's layer cache
# is still used, so only the steps affected by your changes are rerun. Records the tag in
# .local-build so a later `make up` doesn't replace the images.
build:
	@IMAGE_TAG=$(IMAGE_TAG) docker compose build
	@echo $(IMAGE_TAG) > .local-build
	@IMAGE_TAG=$(IMAGE_TAG) $(START)
	@echo ""
	@echo "Built image tag $(IMAGE_TAG) locally"
	@$(MAKE) --no-print-directory url

# Stops the environment completely and removes the connected containers and networks.
down:
	docker compose down

# Recreates the containers without rebuilding the images. `docker compose restart` isn't
# enough: environment variables (including env_file) are fixed when a container is
# created, so only a recreate picks up .env changes. Named volumes are kept.
restart:
	@IMAGE_TAG=$(IMAGE_TAG) docker compose create --force-recreate
	@IMAGE_TAG=$(IMAGE_TAG) $(START)

# --- LOGS ---

# Stream the Django backend logs
logs-api:
	docker compose logs -f backend

# Stream the Next.js frontend logs
logs-web:
	docker compose logs -f frontend

# --- SHELLS & COMMANDS ---

# Print out the URLs for the local and network access.
url:
	@echo "" && \
	echo "Plancake Industries" && \
	echo "   - Local:   http://localhost:3000" && \
	echo "   - Network: $(NETWORK_URL)" && \
	echo ""

# Open a terminal inside the frontend container
shell-web:
	docker compose exec -it frontend /bin/sh

# Open a terminal inside the backend container
shell-api:
	docker compose exec -it backend /bin/bash

# Run Django migrations inside the running container. With a target migration, migrates
# the api app to it.
migrate:
	docker compose exec backend python manage.py migrate $(if $(MIGRATION),api $(MIGRATION))

# Generate new Django migrations inside the running container. Runs as your host user so
# the new migration files aren't owned by root on Linux.
makemigrations:
	docker compose exec --user $(HOST_USER) backend python manage.py makemigrations api
