# Plancake

A scheduling website that solves the logistics problem of figuring out when everyone is available to meet.

## Tech Stack

| Layer            | Technology                           |
| :--------------- | :----------------------------------- |
| Frontend         | Next.js (React, TypeScript)          |
| Backend          | Django (ASGI, served via Uvicorn)    |
| Database         | PostgreSQL                           |
| Cache / Pub-Sub  | Redis (live updates + Celery broker) |
| Background Tasks | Celery (worker + beat)               |

## Project Structure

This is a monorepo containing both the frontend client and the backend API service.

```bash
plancake/
├── backend/    # Django API server
└── frontend/   # Next.js application
```

## Getting Started

You can run the project with Docker or natively (installing everything on your machine yourself):

- **Docker** is the quickest way to get started, and everyone gets the same environment.
- **Native setup** gives you more control, e.g. for running Celery or using your editor's debugger.

### Prerequisites

- A PostgreSQL database, either installed on your machine or hosted (e.g. [Supabase](https://supabase.com), which has a free tier)
- **For Docker:** [Docker Desktop](https://www.docker.com/products/docker-desktop/) (or Docker Engine with Compose on Linux), and `make`, which macOS and Linux already have
- **For native setup:** Node.js 24 and Python 3.13, plus Redis (see the [Backend Setup](backend/README.md))

### `.env` Files

Copy each folder's `.env.example` to a new `.env` file in the same folder, and fill in the values:

- [`backend/.env.example`](backend/.env.example) → `backend/.env`
- [`frontend/.env.example`](frontend/.env.example) → `frontend/.env`

Docker and native setup use the same `.env` files. One difference: with Docker, if your database runs on your own machine, set `DB_HOST=host.docker.internal` instead of `localhost`. See the [Backend Setup](backend/README.md#env-file) for what each variable is for.

### Native Setup

For native setup, follow the setup instructions in these READMEs:

- [Backend Setup](backend/README.md)
- [Frontend Setup](frontend/README.md)

### Docker Setup

Docker runs the app in three containers, which you control with a few `make` commands:

| Container  | What it runs                                                               |
| :--------- | :------------------------------------------------------------------------- |
| `frontend` | The Next.js dev server. Reloads automatically when you change the code.    |
| `backend`  | The Django API (Uvicorn). Restarts automatically when you change the code. |
| `redis`    | Redis, for live updates and Celery                                         |

> **Note:** The database and Celery are not included. The backend uses the database set in `backend/.env`. Celery only runs a nightly cleanup task, so you don't need it for normal work; to run it, see the [Backend Setup](backend/README.md#automated-tasks-optional). If Redis is already running on your machine, stop it first, because the `redis` container uses the same port (6379).

For the full guide, including troubleshooting and how the images are built and published, see [`docs/docker.md`](docs/docker.md).

#### Quick Start

```bash
make up
```

This pulls the published images for the version in `frontend/package.json` and starts the stack in the background. If that version hasn't been published yet, the pull prints a `denied` warning and the images are built locally instead, which takes a few minutes the first time. Once it's running:

- Local: http://localhost:3000
- Network: printed to the terminal, for testing on other devices on your network

#### Make Commands

The most commonly used commands:

| Task         | Command        | Description                                                                    |
| :----------- | :------------- | :----------------------------------------------------------------------------- |
| Start/Resume | `make up`      | Pulls the images for this version and starts the containers in the background  |
| Rebuild      | `make build`   | Rebuilds images from your working tree (bypasses the registry) and starts them |
| Stop         | `make down`    | Stops and removes containers and networks                                      |
| Restart      | `make restart` | Recreates containers without rebuilding images (applies `.env` changes)        |

Run `make help` to see every command, or see the [full list](docs/docker.md#commands).

Code changes show up immediately, without rebuilding. Run `make restart` after changing a `.env` file or dependencies, and `make build` only after changing a Dockerfile. See [when you need to restart or rebuild](docs/docker.md#when-you-need-to-restart-or-rebuild).

If something goes wrong, check [Troubleshooting](docs/docker.md#troubleshooting).
