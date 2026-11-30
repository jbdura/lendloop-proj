#!/usr/bin/env bash
# Calls the signed overdue-loans endpoint in Convex, the same way the n8n workflow does.
# Usage: N8N_CALLBACK_SECRET=... CONVEX_SITE_URL=https://<name>.convex.site ./scripts/check-overdue.sh
set -euo pipefail
secret="${N8N_CALLBACK_SECRET:?Set N8N_CALLBACK_SECRET}"
base="${CONVEX_SITE_URL:?Set CONVEX_SITE_URL}"
path="/automation/overdue"
ts=$(date +%s)
sig=$(printf '%s' "$ts.GET.$path." | openssl dgst -sha256 -hmac "$secret" -hex | sed 's/^.* //')
curl -sS -i "$base$path" -H "X-LendLoop-Timestamp: $ts" -H "X-LendLoop-Signature: sha256=$sig"
echo
