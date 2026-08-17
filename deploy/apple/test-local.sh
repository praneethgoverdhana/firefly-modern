#!/bin/sh
set -eu

SCRIPT_DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"

sh "${SCRIPT_DIR}/start-local.sh"

attempt=0
until curl --fail --silent --show-error http://127.0.0.1:3000/healthz >/dev/null; do
  attempt=$((attempt + 1))
  if [ "$attempt" -ge 20 ]; then
    echo "Ledger UI did not become healthy. Inspect it with: container logs firefly-modern-ui"
    exit 1
  fi
  sleep 2
done

echo "Apple Container smoke test passed: http://localhost:3000/healthz"

attempt=0
until curl --fail --silent --show-error --location http://127.0.0.1:8080 >/dev/null; do
  attempt=$((attempt + 1))
  if [ "$attempt" -ge 30 ]; then
    echo "Firefly core did not become ready. Inspect it with: container logs -n 200 firefly-modern-app"
    exit 1
  fi
  sleep 2
done

echo "Firefly core readiness check passed: http://localhost:8080"
