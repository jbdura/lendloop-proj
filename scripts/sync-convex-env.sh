#!/usr/bin/env bash
# Pushes the variables that Convex functions read to your Convex dev deployment.
# Convex doesn't read .env files at runtime, so these values must live in the deployment itself.
# Each value has one source of truth:
#   .env               LENDLOOP_WEBHOOK_SECRET, N8N_CALLBACK_SECRET, N8N_PUBLIC_URL
#   client/.env.local  CLERK_FRONTEND_API_URL, BOOTSTRAP_ADMIN_EMAIL
# Usage: bash scripts/sync-convex-env.sh
set -euo pipefail
cd "$(dirname "$0")/.."

# Reads KEY from a dotenv file without sourcing it. Drops trailing inline comments.
get() { grep -E "^$2=" "$1" | tail -n1 | cut -d= -f2- | sed -E 's/[[:space:]]+#.*$//' || true; }

# Prints the value, or stops the script when it's empty.
require() {
  if [ -z "$2" ]; then
    echo "Missing $1 in $3." >&2
    exit 1
  fi
  printf '%s' "$2"
}

webhook_secret=$(require LENDLOOP_WEBHOOK_SECRET "$(get .env LENDLOOP_WEBHOOK_SECRET)" .env)
callback_secret=$(require N8N_CALLBACK_SECRET "$(get .env N8N_CALLBACK_SECRET)" .env)
public_url=$(require N8N_PUBLIC_URL "$(get .env N8N_PUBLIC_URL)" .env)
issuer=$(require CLERK_FRONTEND_API_URL "$(get client/.env.local CLERK_FRONTEND_API_URL)" client/.env.local)
admin_email=$(require BOOTSTRAP_ADMIN_EMAIL "$(get client/.env.local BOOTSTRAP_ADMIN_EMAIL)" client/.env.local)

case "$public_url" in
  https://*) ;;
  *)
    echo "N8N_PUBLIC_URL must be an https tunnel URL. Convex can't reach $public_url." >&2
    exit 1
    ;;
esac
case "$issuer" in
  https://*) ;;
  *)
    echo "CLERK_FRONTEND_API_URL must start with https://. Convex needs the full issuer URL." >&2
    exit 1
    ;;
esac

cd client
set_var() {
  npx convex env set "$1" "$2" > /dev/null
  echo "Set $1"
}

set_var LENDLOOP_WEBHOOK_SECRET "$webhook_secret"
set_var N8N_CALLBACK_SECRET "$callback_secret"
set_var N8N_WEBHOOK_URL "${public_url%/}/webhook/lendloop-loan-events"
set_var CLERK_JWT_ISSUER_DOMAIN "$issuer"
set_var BOOTSTRAP_ADMIN_EMAIL "$admin_email"

echo "Done. Run 'cd client && npx convex env list' to confirm the deployment has all five."
