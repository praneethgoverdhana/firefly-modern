#!/bin/sh
set -u

for service in firefly-modern-ui firefly-modern-cron firefly-modern-app firefly-modern-db; do
  container stop "$service" 2>/dev/null || true
  attempt=0
  while container list --all | awk -v name="$service" '$1 == name { found = 1 } END { exit found ? 0 : 1 }'; do
    container delete "$service" 2>/dev/null || true
    attempt=$((attempt + 1))
    if [ "$attempt" -ge 15 ]; then
      echo "Timed out removing ${service}." >&2
      break
    fi
    sleep 1
  done
done

echo "Local containers stopped. Named volumes were preserved."
