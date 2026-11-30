# LendLoop

A neighborhood tool-lending board. Neighbors list tools, request to borrow them for a date range, and
owners approve or decline. n8n sends loan notifications and a daily overdue reminder.

- **Web app:** Next.js (App Router), Clerk for sign-in, shadcn/ui, in `client/`
- **Backend:** Convex (database, functions, scheduled jobs, signed HTTP endpoints), in `client/convex/`
- **Automation:** n8n in Docker, with workflows in `n8n/workflows/`

## How it fits together

1. A loan mutation (request, approve, decline, cancel, return) writes the loan and an outbox row in the
   same transaction.
2. A Convex action sends the event to n8n as a signed webhook (HMAC-SHA256 over timestamp and body).
   Failed sends retry with backoff for about 7.5 minutes. After five failures the row is `failed`, and an
   admin can retry it from the admin page.
3. The **Loan notifications** workflow verifies the signature, skips events it already handled, composes
   a notification, and writes the result back to Convex through a second signed endpoint.
4. The **Overdue reminders** workflow runs daily at 09:00 (`N8N_TIMEZONE`). It fetches overdue loans from
   Convex with a signed request, composes one reminder per loan, and records each one. Convex stores an
   idempotency key per loan per day.
5. The **Error handler** workflow logs failures, and posts them to `ALERT_WEBHOOK_URL` when you set it.

Notifications are mocked: the message is logged and kept in the n8n execution data. Replace the
`Compose notification` node with an Email, Slack, or Discord node to send for real.

## Rules

- **Roles:** `user` and `admin`. The first user who signs in with a verified `BOOTSTRAP_ADMIN_EMAIL`
  becomes an admin. Admins can remove any listing, see all loans, set the **trusted lender** flag, and
  retry failed notifications. The flag is informational and changes no behavior.
- **Becoming an admin:** set `BOOTSTRAP_ADMIN_EMAIL` to your email, run `bash scripts/sync-convex-env.sh`,
  and sign in. The email is checked only when Convex creates your user row, so if you signed in before
  setting it, open the Convex dashboard, go to **Data** > `users`, and change your `role` to `admin`.
  The same edit promotes any other user. The app has no promote button, so a client can't choose its role.
  Admins see an **Admin** link in the header that opens `/admin`.
- **Dates:** inclusive calendar dates in UTC, at most 60 days, and the start can't be in the past.
- **Overlap:** only approved loans block a date range. Pending requests don't, and approval re-checks.
- **One request per tool:** a borrower can have one open request (pending, or approved and not yet
  returned) per tool. The card shows "You requested this" or "You're borrowing this" instead of the button.
- **Not returned yet:** while an approved loan is past its end date and not marked returned, nobody can
  request or be approved for that tool.
- **Cancel:** borrowers can cancel a pending request. An approved loan is a commitment, and the owner
  ends it by marking the tool returned.
- **Availability:** a tool shows "On loan until" once an approved loan has started, and lists approved
  bookings that start later under "Booked".
- **Return:** only the owner marks a loan returned. Until then an approved loan past its end date is
  overdue, and the tool shows as on loan.

## Run it locally

You need Node.js, pnpm, Docker, a Convex account, and a Clerk account.

1. **Install and configure the app.**

   ```bash
   cd client
   pnpm install
   cp .env.example .env.local   # fill in the Clerk keys and BOOTSTRAP_ADMIN_EMAIL
   npx convex dev               # creates the deployment and writes CONVEX_DEPLOYMENT, then keep it running
   ```

   In the Clerk dashboard, enable the Convex integration so Clerk issues tokens with the `convex`
   audience. Put the deployment URLs from the Convex dashboard in `.env.local`.

2. **Configure n8n.** In the repository root, run `cp .env.example .env` and set the three secrets with
   `openssl rand -hex 32` (use a different value for each).

3. **Start n8n and the tunnel.** Convex has to reach n8n over the internet, so the tunnel is required.

   ```bash
   docker compose --profile tunnel up -d
   bash scripts/update-tunnel-url.sh   # saves the tunnel URL and pushes all Convex variables
   ./scripts/import-workflows.sh       # imports and publishes the three workflows
   ```

   Quick tunnel URLs change on every start. Run `update-tunnel-url.sh` again after each restart. Open
   `http://localhost:5678` once to create the n8n owner account.

4. **Start the app.**

   ```bash
   cd client && pnpm dev
   ```

## Test the automation

- `bash scripts/send-test-event.sh <webhook-url> bad` sends a bad signature and expects a 401.
- `LOAN_ID=<real loan _id> bash scripts/send-test-event.sh <webhook-url>` sends a signed event. Send it
  twice to see `processed`, then `duplicate`. Set `LENDLOOP_WEBHOOK_SECRET` from `.env` first.
- `bash scripts/check-overdue.sh` runs the signed overdue lookup against Convex.

## Security notes

- The n8n editor listens on `127.0.0.1` only. The tunnel reaches n8n through an nginx allow-list
  (`n8n/nginx.conf`) that forwards a single path, `POST /webhook/lendloop-loan-events`.
- Both directions are signed, and requests older than five minutes are rejected.
- n8n keeps execution data for 72 hours. It holds the raw event, including the recipient's email.
- `N8N_BLOCK_ENV_ACCESS_IN_NODE` is `false` so Code nodes can read the signing secrets. That also lets
  anyone who can edit workflows read `N8N_ENCRYPTION_KEY`. Keep the editor private.
- Don't commit `.env` or `client/.env.local`. If you rotate `N8N_ENCRYPTION_KEY`, delete `n8n/data`
  first, because n8n refuses to start when the key doesn't match the stored one.

## Known limits

- n8n's duplicate check is best effort. Convex's idempotency key is the authoritative guard.
- Quick tunnels have no uptime guarantee. A named tunnel avoids the URL changes.
- `scripts/export-workflows.sh` exports with n8n metadata (versions, timestamps), so expect noisy diffs.
