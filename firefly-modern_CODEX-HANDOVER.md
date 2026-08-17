# Firefly Modern — Codex Handover

Updated: 2026-08-16

## 1. Project objective

Firefly Modern is a high-end React/Tailwind client for Firefly III. Firefly III remains the accounting backend and should stay unmodified wherever possible. The new client uses Firefly’s REST API through a server-side proxy so the personal access token is never exposed to the browser.

The product goal is functional parity with Firefly III, presented in a calmer, more modern finance workspace. The first working surface is the transaction and financial overview workspace; the full navigation must make all Firefly-native areas discoverable.

## 2. Repositories and paths

GitHub fork:

`https://github.com/praneethgoverdhana/firefly-modern`

The user’s local checkout, where commands are being run:

`/Users/praneethgoverdhana/OpenCloud/Personal/Codex Workspace/firefly-modern`

Open Design workspace copy:

`/Users/praneethgoverdhana/Library/Application Support/Open Design/namespaces/release-stable/data/projects/e6ca1c0d-92d9-4478-9a39-988b756ad80c/firefly-modern`

Important: the Open Design environment can read the linked local checkout but cannot write to it. Changes intended for the user’s running checkout must be applied by the user in their local terminal, or committed/synced through the normal repository workflow.

## 3. Current architecture

```text
Apple Container / Docker Compose
        ├── modern UI (React + TypeScript + Tailwind)
        ├── Firefly III core
        ├── MariaDB
        └── cron worker
```

The UI server is a small Node server-side proxy. It forwards API requests to Firefly and injects `FIREFLY_ACCESS_TOKEN` server-side. The browser should not receive the token.

Main directories:

- `modern-ui/` — React/Tailwind UI and proxy server.
- `modern-ui/src/App.tsx` — current dashboard UI and transaction loading.
- `modern-ui/src/firefly.ts` — Firefly API client.
- `modern-ui/server.mjs` — health endpoint and server-side API proxy.
- `modern-ui/src/styles.css` — UI styling.
- `deploy/docker-compose.yml` — homelab Docker Compose definition.
- `deploy/.env.example` — deployment configuration template.
- `deploy/apple/start-local.sh` — native Apple Container startup script.
- `deploy/apple/test-local.sh` — Apple Container UI smoke test.
- `deploy/apple/stop-local.sh` — stops/removes only the four project containers; named volumes are preserved.
- `deploy/apple/README.md` — Apple Container instructions.

## 4. Locked visual direction

The UI direction is Apple-inspired and already approved by the user:

- Premium, restrained finance workspace.
- SF Pro Display-style hierarchy for headings and SF Pro Text-style utility copy.
- Near-black ink, white, pale Apple gray, and one blue action accent.
- Quiet chrome, generous spacing, dense but readable finance tables.
- Consistent side-navigation typography: section labels, destinations, and metadata must not accidentally share the metadata style.
- Primary accent blue is reserved for genuine actions, links, focus, and selected states.
- No decorative gradients, emoji controls, generic AI dashboard decoration, or repeated solid CTAs.

The user specifically corrected an earlier navigation issue: `Categories & tags`, `Reports`, `Import & export`, and `API & settings` must use the same destination typography and color as sibling destinations such as `Budgets` and `Bills & Subscriptions`.

## 5. Firefly feature parity map

The current blueprint exposes these Firefly areas through navigation/parity mapping:

- Dashboard and transactions.
- Accounts.
- Budgets.
- Bills and subscriptions/recurrences.
- Piggy banks/goals.
- Categories and tags.
- Rules and rule groups.
- Reports and insights.
- Import and export.
- API and settings.
- Webhooks.
- Administration.

Do not replace Firefly’s double-entry model, recurring transactions, rules, reports, import flows, account types, attachments, transfers, or API semantics with invented client-only behavior.

## 6. First-run environment setup

`deploy/.env` is intentionally ignored by Git. It must be created locally from `.env.example`.

From the user’s checkout:

```sh
cd "/Users/praneethgoverdhana/OpenCloud/Personal/Codex Workspace/firefly-modern"
cp deploy/.env.example deploy/.env
```

For a new installation, generate the values like this:

```sh
APP_KEY="base64:$(openssl rand -base64 32 | tr -d '\n')"
DB_PASSWORD="$(openssl rand -hex 24)"
DB_ROOT_PASSWORD="$(openssl rand -hex 24)"
STATIC_CRON_TOKEN="$(openssl rand -hex 16)"

sed -i '' \
  -e "s|^APP_KEY=.*|APP_KEY=${APP_KEY}|" \
  -e "s|^DB_PASSWORD=.*|DB_PASSWORD=${DB_PASSWORD}|" \
  -e "s|^DB_ROOT_PASSWORD=.*|DB_ROOT_PASSWORD=${DB_ROOT_PASSWORD}|" \
  -e "s|^STATIC_CRON_TOKEN=.*|STATIC_CRON_TOKEN=${STATIC_CRON_TOKEN}|" \
  -e 's|^FIREFLY_ACCESS_TOKEN=.*|FIREFLY_ACCESS_TOKEN=|' \
  -e 's|^APP_URL=.*|APP_URL=http://localhost:8080|' \
  deploy/.env
```

Set `SITE_OWNER` to the user’s email address. Leave `FIREFLY_ACCESS_TOKEN` empty for first boot because no Firefly account exists yet.

Do not use a raw 64-character hex value for `APP_KEY`. Laravel expects a valid encryption key; the safe format above begins with `base64:`. The earlier raw-hex value caused:

```text
Unsupported cipher or incorrect key length
```

## 7. First-run URLs and order

The Apple Container script should publish:

- Firefly core: `127.0.0.1:8080 -> container:8080`
- Modern UI: `127.0.0.1:3000 -> container:3000`

The Firefly app block in `deploy/apple/start-local.sh` must contain the port mapping exactly here, after the uploads volume and before the image:

```sh
container run --detach --name "$APP_CONTAINER" --network "$NETWORK" \
  --env-file "$ENV_FILE" \
  --env "DB_HOST=${DB_IP}" \
  --volume firefly-modern-uploads:/var/www/html/storage/upload \
  --publish 127.0.0.1:8080:8080/tcp \
  "fireflyiii/core:${FIREFLY_CORE_TAG}"
```

Do not put the `8080` mapping on MariaDB, cron, or the UI block. The UI keeps its separate `3000:3000` mapping.

First boot flow:

1. Start the stack.
2. Open `http://127.0.0.1:8080`.
3. Complete Firefly III’s first-time setup and create the user account.
4. Create a Firefly personal access token.
5. Put the token in `deploy/.env` as `FIREFLY_ACCESS_TOKEN=...`.
6. Recreate/restart the stack.
7. Open the modern client at `http://127.0.0.1:3000`.

The modern UI does not currently create Firefly accounts. Firefly’s own setup page is the first-run account surface.

## 8. Confirmed Apple Container networking issue and required code fix

The user’s logs proved that the main failure is not the published port. MariaDB and Firefly containers were both running, but Firefly could not resolve the database name:

```text
getaddrinfo for firefly-modern-db failed: Temporary failure in name resolution
```

The current Apple script incorrectly assumes Docker Compose-style service DNS. The script currently uses container names in three cross-container places:

```sh
DB_HOST=${DB_CONTAINER}
http://${APP_CONTAINER}:8080
FIREFLY_UPSTREAM=http://${APP_CONTAINER}:8080
```

Replace these with runtime container IPs. Do not hardcode the observed IPs because Apple Container can assign different IPs after recreation.

Add this function after the variable declarations in `deploy/apple/start-local.sh`:

```sh
get_container_ip() {
  container_name="$1"
  attempt=0

  while [ "$attempt" -lt 30 ]; do
    container_ip="$(container list --all | awk -v name="$container_name" '$1 == name {sub(/\/.*/, "", $6); print $6; exit}')"

    if [ -n "$container_ip" ]; then
      printf '%s\n' "$container_ip"
      return 0
    fi

    attempt=$((attempt + 1))
    sleep 1
  done

  echo "Could not find IP for ${container_name}." >&2
  return 1
}
```

Immediately after the MariaDB `container run` block:

```sh
DB_IP="$(get_container_ip "$DB_CONTAINER")"
```

Use this in the Firefly app block:

```sh
--env "DB_HOST=${DB_IP}" \
```

Immediately after the Firefly app `container run` block:

```sh
APP_IP="$(get_container_ip "$APP_CONTAINER")"
```

Use `APP_IP` in both places below:

```sh
http://${APP_IP}:8080
```

```sh
--env "FIREFLY_UPSTREAM=http://${APP_IP}:8080" \
```

This affects:

- Firefly → MariaDB.
- Cron → Firefly.
- Modern UI → Firefly.

Apple Container’s custom networks isolate containers, but they do not behave like Docker Compose service discovery. The runtime has an open request for first-class container-to-container DNS aliases.

## 9. Recreate after changing the Apple script

Run from the user’s local checkout:

```sh
cd "/Users/praneethgoverdhana/OpenCloud/Personal/Codex Workspace/firefly-modern"
sh deploy/apple/stop-local.sh
sh deploy/apple/test-local.sh
```

The stop script removes only:

- `firefly-modern-ui`
- `firefly-modern-cron`
- `firefly-modern-app`
- `firefly-modern-db`

It preserves the named database and uploads volumes. Do not delete those volumes during first-run troubleshooting unless the user explicitly wants to erase the local Firefly data.

## 10. Apple Container command vocabulary

This installation does not support Docker’s `ps` or `logs --tail` syntax.

Use:

```sh
container list --all
container logs -n 200 firefly-modern-app
container logs -n 100 firefly-modern-db
container inspect firefly-modern-app
container system version
```

The user has Apple Container `1.2.2` installed. The UI smoke test currently validates only:

```text
http://localhost:3000/healthz
```

It does not prove that Firefly core is ready on port `8080`.

## 11. Useful troubleshooting signals

### Laravel encryption error

```text
Unsupported cipher or incorrect key length
```

Fix `APP_KEY` using the `base64:` generation above, then recreate the app container. Do not delete volumes when no account/data exists.

### Database DNS error

```text
getaddrinfo for firefly-modern-db failed
```

The Apple script is still using the container name. Apply the dynamic `DB_IP` fix.

### Database is ready but Firefly still cannot connect

MariaDB logs should include:

```text
mariadbd: ready for connections.
```

If that appears and Firefly still reports a name-resolution failure, the problem is the hostname, not MariaDB readiness.

### Mail warnings

These warnings are non-blocking for local first boot:

```text
Environment variable MAIL_MAILER is empty.
Environment variable MAIL_FROM is empty.
```

They can be configured later for password reset and notifications.

## 12. Next implementation priorities

1. Apply and verify dynamic-IP networking in `deploy/apple/start-local.sh`.
2. Add a real Firefly readiness check to `test-local.sh`; currently it only checks the UI health endpoint.
3. Complete Firefly first-run setup and token injection.
4. Finish the transactions vertical slice: list, filters, detail, create, edit, split transactions, transfers, attachments, and validation.
5. Build accounts and budgets.
6. Add bills/recurrences, rules, reports, imports/exports, webhooks, API settings, and administration.
7. Verify the Docker Compose homelab deployment separately. Docker Compose service names such as `db` and `app` are appropriate there; do not assume the same name-resolution behavior in Apple Container.
8. Keep Firefly core pinned and as close to upstream as possible so upgrades remain manageable.

## 13. Security and operational rules

- Never commit `deploy/.env`.
- Never paste `APP_KEY`, database passwords, root passwords, or personal access tokens into chat or issue reports.
- Keep `FIREFLY_ACCESS_TOKEN` server-side.
- Preserve named volumes during routine restart/recreate operations.
- Do not modify Firefly’s accounting backend unless a concrete API limitation requires it.
- Test both Apple Container locally and Docker Compose for the homelab deployment contract.
