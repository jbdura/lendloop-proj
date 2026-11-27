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
grep -rniE "secret|password|api[_-]?key" n8n/workflows && echo "Check the lines above for leaked secrets." || echo "Exported. No secret-like strings found."
