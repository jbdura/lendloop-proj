#!/usr/bin/env bash
# Run this after `docker compose --profile tunnel up -d`. Quick tunnel URLs change on every start, so
# this script reads the new URL from the tunnel logs, saves it as N8N_PUBLIC_URL in .env, pushes it to
# Convex as N8N_WEBHOOK_URL, and recreates n8n so its WEBHOOK_URL matches.
# Outbox events that already failed stay failed. Retry them from the admin view.
# Usage: bash scripts/update-tunnel-url.sh
set -euo pipefail
cd "$(dirname "$0")/.."

url=""
for _ in $(seq 1 30); do
  url=$(docker compose --profile tunnel logs --no-log-prefix tunnel 2>&1 \
    | grep -oE 'https://[a-z0-9-]+\.trycloudflare\.com' \
    | grep -v '^https://api\.' \
    | tail -n1 || true)
  [ -n "$url" ] && break
  sleep 2
done

if [ -z "$url" ]; then
  echo "No trycloudflare URL in the tunnel logs. Start the tunnel with: docker compose --profile tunnel up -d" >&2
  exit 1
fi

if grep -q '^N8N_PUBLIC_URL=' .env; then
  sed -i "s|^N8N_PUBLIC_URL=.*|N8N_PUBLIC_URL=$url|" .env
else
  printf '\nN8N_PUBLIC_URL=%s\n' "$url" >> .env
fi
echo "N8N_PUBLIC_URL=$url"

bash ./scripts/sync-convex-env.sh
docker compose --profile tunnel up -d n8n
echo "Webhook URL: $url/webhook/lendloop-loan-events"
