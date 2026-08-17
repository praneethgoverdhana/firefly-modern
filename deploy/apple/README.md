# Local testing with Apple Container

These scripts use Apple’s `container` CLI for local deployment and smoke testing. They create an internal network, named volumes for the database and uploads, and four containers: MariaDB, Firefly III, its cron worker, and the React/Tailwind UI.

Apple Container does not currently run Compose files, so the scripts intentionally orchestrate the local services directly. The separate `deploy/docker-compose.yml` remains the portable homelab deployment definition.

## Prerequisites

- Apple Silicon with a macOS release supported by your installed `container` CLI.
- `container` and `curl` on your `PATH`.
- A configured `deploy/.env` file. Copy `deploy/.env.example` and replace every placeholder before running anything.

## Run locally

From the repository root:

```sh
sh deploy/apple/start-local.sh
sh deploy/apple/test-local.sh
```

Open `http://localhost:3000`. The UI health check does not require a Firefly token; live financial data does. Complete Firefly’s setup and create a personal access token before expecting API-backed transactions.

## Stop safely

```sh
sh deploy/apple/stop-local.sh
```

The stop script removes only the four `firefly-modern-*` containers. It deliberately keeps the `firefly-modern-db` and `firefly-modern-uploads` volumes, so test data and uploads persist until you explicitly remove those named volumes.
