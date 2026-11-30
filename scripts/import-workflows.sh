#!/usr/bin/env bash
# Imports the workflows in n8n/workflows into the running n8n container and activates them.
# Workflow IDs are fixed in the JSON, so the error workflow link survives the import.
set -euo pipefail
cd "$(dirname "$0")/.."

for f in error-handler loan-notifications overdue-reminders; do
  docker compose exec -T n8n n8n import:workflow --input="/workflows/$f.json"
done

# Publish all three. n8n 2.x only runs an error workflow once it is published.
for id in LendLoopErr00001 LendLoopEvt00001 LendLoopOvd00001; do
  docker compose exec -T n8n n8n publish:workflow --id="$id"
done

docker compose restart n8n
echo "Done. Webhook URL: <N8N_PUBLIC_URL>/webhook/lendloop-loan-events"
