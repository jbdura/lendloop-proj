#!/usr/bin/env bash
# Sends a signed sample loan event to the n8n webhook, the same way Convex does.
# Usage: LOAN_ID=<real loan id> LENDLOOP_WEBHOOK_SECRET=... ./scripts/send-test-event.sh http://localhost:5678/webhook/lendloop-loan-events
# LOAN_ID must be the _id of a loan in your Convex deployment. n8n writes the notification back to
# that loan, and Convex rejects unknown ids, so a made-up id fails the run after the write-back retries.
# Add a second argument, "bad", to send a bad signature and confirm it is rejected with 401.
# That case needs no LOAN_ID.
set -euo pipefail
url="${1:?Pass the webhook URL}"
secret="${LENDLOOP_WEBHOOK_SECRET:?Set LENDLOOP_WEBHOOK_SECRET}"
[ "${2:-}" = "bad" ] && secret="wrong-secret"

loan_id="${LOAN_ID:-}"
if [ -z "$loan_id" ]; then
  if [ "${2:-}" = "bad" ]; then
    loan_id="test-loan"
  else
    echo "Set LOAN_ID to the _id of a real loan from your Convex dashboard." >&2
    exit 1
  fi
fi

# Set EVENT_ID to a fixed value and send twice to see de-duplication.
event_id="${EVENT_ID:-loan.requested:test-$(date +%s)}"
body=$(printf '{"eventId":"%s","eventType":"loan.requested","occurredAt":"%s","loan":{"id":"%s","status":"pending","toolName":"Cordless drill","startDate":"2030-01-02","endDate":"2030-01-04"},"recipient":{"name":"Olive","email":"olive@example.com"}}' "$event_id" "$(date -u +%FT%TZ)" "$loan_id")
ts=$(date +%s)
sig=$(printf '%s' "$ts.$body" | openssl dgst -sha256 -hmac "$secret" -hex | sed 's/^.* //')

curl -sS -i -X POST "$url" \
  -H "Content-Type: application/json" \
  -H "X-LendLoop-Timestamp: $ts" \
  -H "X-LendLoop-Signature: sha256=$sig" \
  -H "X-LendLoop-Event-Id: $event_id" \
  --data-raw "$body"
echo
