# Homelab deployment

This stack keeps Firefly III as the finance backend and serves the new React/Tailwind UI at the same hostname. The UI calls Firefly through its own server-side proxy, so `FIREFLY_ACCESS_TOKEN` is never bundled into browser JavaScript.

For local macOS deployment and testing, use the Apple Container scripts in [`apple/README.md`](apple/README.md). This Compose file remains the portable homelab deployment contract.

## First deployment

1. Copy `.env.example` to `.env` and replace every placeholder.
2. Set `FINANCE_HOST` to a domain name if Caddy should obtain TLS certificates. For a LAN-only evaluation, keep `:80` and set `APP_URL` to your homelab URL.
3. Start the stack with `docker compose up -d --build` from this directory.
4. Complete Firefly III’s initial setup, then create a personal access token in its profile and put it in `FIREFLY_ACCESS_TOKEN`.
5. Restart only the UI service: `docker compose up -d ui`.

## Backups

Back up the `firefly_db` and `firefly_uploads` volumes together. The database alone is not sufficient for uploaded attachments.

## Upgrade policy

Update `FIREFLY_CORE_TAG` deliberately, read Firefly III’s release notes, back up the volumes, then run `docker compose pull app && docker compose up -d`.
