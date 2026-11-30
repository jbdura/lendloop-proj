import { httpRouter } from "convex/server";
import { internal } from "./_generated/api";
import { httpAction } from "./_generated/server";
import { verifySignedRequest } from "./lib/hmac";

const http = httpRouter();

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

// Every request from n8n is signed with N8N_CALLBACK_SECRET (a different secret from the one used
// for webhooks in the other direction). The response never says which check failed beyond a 401.
async function verify(req: Request, body: string) {
  const result = await verifySignedRequest({
    secret: process.env.N8N_CALLBACK_SECRET,
    timestamp: req.headers.get("X-LendLoop-Timestamp"),
    signature: req.headers.get("X-LendLoop-Signature"),
    method: req.method,
    path: new URL(req.url).pathname,
    body,
  });
  if (!result.ok) console.warn(`Rejected automation request: ${result.reason}`);
  return result.ok;
}

http.route({
  path: "/automation/overdue",
  method: "GET",
  handler: httpAction(async (ctx, req) => {
    if (!(await verify(req, ""))) return json({ error: "Unauthorized" }, 401);
    const loans = await ctx.runQuery(internal.automation.overdueLoans, {});
    return json({ loans });
  }),
});

http.route({
  path: "/automation/events",
  method: "POST",
  handler: httpAction(async (ctx, req) => {
    const raw = await req.text();
    if (!(await verify(req, raw))) return json({ error: "Unauthorized" }, 401);

    let data: unknown;
    try {
      data = JSON.parse(raw);
    } catch {
      return json({ error: "Body must be JSON." }, 400);
    }
    const { idempotencyKey, loanId, kind, status } = (data ?? {}) as Record<string, unknown>;
    if (
      typeof idempotencyKey !== "string" ||
      typeof loanId !== "string" ||
      (kind !== "notification" && kind !== "reminder") ||
      typeof status !== "string"
    ) {
      return json({ error: "Expected idempotencyKey, loanId, kind, and status." }, 400);
    }

    const result = await ctx.runMutation(internal.automation.recordEvent, {
      idempotencyKey,
      loanId,
      kind,
      status,
    });
    if (!result.ok) return json({ error: result.reason }, 400);
    return json({ created: result.created, updated: result.updated });
  }),
});

export default http;
