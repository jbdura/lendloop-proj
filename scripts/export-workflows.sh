#!/usr/bin/env bash
# Re-exports the workflows after you edit them in the n8n editor.
# Secrets live in environment variables, so the exported JSON contains none.
set -euo pipefail
cd "$(dirname "$0")/.."

docker compose exec -T n8n n8n export:workflow --id=LendLoopErr00001 --output=/tmp/error-handler.json
docker compose exec -T n8n n8n export:workflow --id=LendLoopEvt00001 --output=/tmp/loan-notifications.json
docker compose exec -T n8n n8n export:workflow --id=LendLoopOvd00001 --output=/tmp/overdue-reminders.json
for f in error-handler loan-notifications overdue-reminders; do
  docker compose cp "n8n:/tmp/$f.json" "n8n/workflows/$f.json"
done
# Fail if a secret value from .env ended up in an exported workflow. This matches the values, not
# the names, because the workflow code legitimately mentions $env.N8N_CALLBACK_SECRET and similar.
leaked=0
for name in LENDLOOP_WEBHOOK_SECRET N8N_CALLBACK_SECRET N8N_ENCRYPTION_KEY; do
  value=$(grep -E "^$name=" .env | tail -n1 | cut -d= -f2- | sed -E 's/[[:space:]]+#.*$//' || true)
  [ -n "$value" ] || continue
  if grep -rqF -- "$value" n8n/workflows; then
    echo "The value of $name appears in n8n/workflows. Remove it before you commit." >&2
    leaked=1
  fi
done
[ "$leaked" -eq 0 ] || exit 1
echo "Exported. No secret values from .env found in the workflows."
