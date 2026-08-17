#!/bin/sh
set -eu

SCRIPT_DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
DEPLOY_DIR="$(dirname "$SCRIPT_DIR")"
REPO_ROOT="$(dirname "$DEPLOY_DIR")"
ENV_FILE="${DEPLOY_DIR}/.env"
NETWORK="firefly-modern-local"
DB_CONTAINER="firefly-modern-db"
APP_CONTAINER="firefly-modern-app"
CRON_CONTAINER="firefly-modern-cron"
UI_CONTAINER="firefly-modern-ui"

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

if [ ! -f "$ENV_FILE" ]; then
  echo "Missing ${ENV_FILE}. Copy deploy/.env.example to deploy/.env and fill in every secret."
  exit 1
fi

set -a
. "$ENV_FILE"
set +a

container system start
container network create --internal "$NETWORK" 2>/dev/null || true
container volume create firefly-modern-db 2>/dev/null || true
container volume create firefly-modern-uploads 2>/dev/null || true

container build --tag firefly-modern-ui:local "${REPO_ROOT}/modern-ui"

container run --detach --name "$DB_CONTAINER" --network "$NETWORK" \
  --env "MARIADB_DATABASE=${DB_DATABASE}" \
  --env "MARIADB_USER=${DB_USERNAME}" \
  --env "MARIADB_PASSWORD=${DB_PASSWORD}" \
  --env "MARIADB_ROOT_PASSWORD=${DB_ROOT_PASSWORD}" \
  --volume firefly-modern-db:/var/lib/mysql \
  mariadb:lts

DB_IP="$(get_container_ip "$DB_CONTAINER")"

container run --detach --name "$APP_CONTAINER" --network "$NETWORK" \
  --env-file "$ENV_FILE" \
  --env "DB_HOST=${DB_IP}" \
  --volume firefly-modern-uploads:/var/www/html/storage/upload \
  --publish 127.0.0.1:8080:8080/tcp \
  "fireflyiii/core:${FIREFLY_CORE_TAG}"

container exec --user root "$APP_CONTAINER" \
  chown -R www-data:www-data /var/www/html/storage/upload

APP_IP="$(get_container_ip "$APP_CONTAINER")"

container run --detach --name "$CRON_CONTAINER" --network "$NETWORK" \
  --env-file "$ENV_FILE" \
  alpine:3.21 /bin/sh -ec "if apk add --no-cache tzdata >/dev/null 2>&1; then ln -sf /usr/share/zoneinfo/\"\$TZ\" /etc/localtime; else echo 'tzdata unavailable; cron will use UTC.' >&2; fi; echo \"0 3 * * * wget -qO- http://${APP_IP}:8080/api/v1/cron/\$STATIC_CRON_TOKEN\" | crontab -; exec crond -f -L /dev/stdout"

container run --detach --name "$UI_CONTAINER" --network "$NETWORK" --publish 3000:3000 \
  --env "FIREFLY_UPSTREAM=http://${APP_IP}:8080" \
  --env "FIREFLY_ACCESS_TOKEN=${FIREFLY_ACCESS_TOKEN}" \
  firefly-modern-ui:local

echo "Ledger UI is starting at http://localhost:3000"
echo "Use deploy/apple/test-local.sh to run the UI health check."
