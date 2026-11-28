import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import {
  internalAction,
  internalMutation,
  internalQuery,
  mutation,
  query,
} from "./_generated/server";
import { requireAdmin } from "./lib/auth";
import { hmacHex } from "./lib/hmac";
import { EVENT_RECIPIENT, type LoanEventType } from "./lib/outbox";

const MAX_ATTEMPTS = 5;
const BASE_BACKOFF_MS = 30_000; // 30s, 60s, 120s, 240s between the five attempts
const REQUEUE_AFTER_MS = 10 * 60_000;
const REQUEST_TIMEOUT_MS = 10_000;

type DispatchPayload =
  | { kind: "skip" }
  | { kind: "error"; message: string }
  | { kind: "ready"; eventId: string; body: string };

// Builds the webhook body at send time. Only the fields the notification needs are included:
// one recipient, the tool name, the dates, and the new status. The outbox row itself holds no PII.
export const getDispatchPayload = internalQuery({
  args: { outboxId: v.id("outbox") },
  handler: async (ctx, { outboxId }): Promise<DispatchPayload> => {
    const row = await ctx.db.get(outboxId);
    if (!row || row.status === "sent") return { kind: "skip" };

    const loan = await ctx.db.get(row.loanId);
    if (!loan) return { kind: "error", message: "Loan no longer exists." };

    const recipientId =
      EVENT_RECIPIENT[row.eventType as LoanEventType] === "owner" ? loan.ownerId : loan.borrowerId;
    const recipient = await ctx.db.get(recipientId);
    if (!recipient) return { kind: "error", message: "Recipient no longer exists." };

    const body = JSON.stringify({
      eventId: row.eventId,
      eventType: row.eventType,
      occurredAt: new Date(row._creationTime).toISOString(),
      loan: {
        id: loan._id,
        status: loan.status,
        toolName: loan.toolName,
        startDate: loan.startDate,
        endDate: loan.endDate,
      },
      recipient: { name: recipient.name, email: recipient.email },
    });
    return { kind: "ready", eventId: row.eventId, body };
  },
});

export const markSent = internalMutation({
  args: { outboxId: v.id("outbox") },
  handler: async (ctx, { outboxId }) => {
    const row = await ctx.db.get(outboxId);
    if (!row) return;
    await ctx.db.patch(outboxId, {
      status: "sent",
      attempts: row.attempts + 1,
      lastError: undefined,
    });
  },
});

// Records the failure and schedules the next attempt with exponential backoff. After the last
// attempt the row becomes "failed", which the admin view lists and can retry.
export const markFailure = internalMutation({
  args: { outboxId: v.id("outbox"), error: v.string() },
  handler: async (ctx, { outboxId, error }) => {
    const row = await ctx.db.get(outboxId);
    if (!row || row.status === "sent") return;

    const attempts = row.attempts + 1;
    const lastError = error.slice(0, 500);
    if (attempts >= MAX_ATTEMPTS) {
      await ctx.db.patch(outboxId, { status: "failed", attempts, lastError, lastAttemptAt: Date.now() });
      console.error(`Outbox event ${row.eventId} failed permanently: ${lastError}`);
      return;
    }
    await ctx.db.patch(outboxId, { attempts, lastError, lastAttemptAt: Date.now() });
    const delay = BASE_BACKOFF_MS * 2 ** (attempts - 1);
    await ctx.scheduler.runAfter(delay, internal.outbox.dispatch, { outboxId });
  },
});

export const dispatch = internalAction({
  args: { outboxId: v.id("outbox") },
  handler: async (ctx, { outboxId }): Promise<void> => {
    const payload = await ctx.runQuery(internal.outbox.getDispatchPayload, { outboxId });
    if (payload.kind === "skip") return;
    if (payload.kind === "error") {
      await ctx.runMutation(internal.outbox.markFailure, { outboxId, error: payload.message });
      return;
    }

    const url = process.env.N8N_WEBHOOK_URL;
    const secret = process.env.LENDLOOP_WEBHOOK_SECRET;
    if (!url || !secret) {
      await ctx.runMutation(internal.outbox.markFailure, {
        outboxId,
        error: "N8N_WEBHOOK_URL or LENDLOOP_WEBHOOK_SECRET is not set.",
      });
      return;
    }

    const timestamp = Math.floor(Date.now() / 1000).toString();
    const signature = await hmacHex(secret, `${timestamp}.${payload.body}`);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-LendLoop-Timestamp": timestamp,
          "X-LendLoop-Signature": `sha256=${signature}`,
          "X-LendLoop-Event-Id": payload.eventId,
        },
        body: payload.body,
        signal: controller.signal,
      });
      if (!res.ok) throw new Error(`n8n responded with HTTP ${res.status}`);
      await ctx.runMutation(internal.outbox.markSent, { outboxId });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await ctx.runMutation(internal.outbox.markFailure, { outboxId, error: message });
    } finally {
      clearTimeout(timer);
    }
  },
});

// Safety net for rows whose scheduled dispatch was lost. A row counts as stale when its last attempt
// (or its creation, if it has had none) is older than the cutoff, so rows waiting on a backoff retry
// or a fresh admin retry are left alone. Dispatch is safe to run twice because
// n8n deduplicates on the event id and the action skips rows that are already sent.
export const requeueStale = internalMutation({
  args: {},
  handler: async (ctx) => {
    const cutoff = Date.now() - REQUEUE_AFTER_MS;
    const pending = await ctx.db
      .query("outbox")
      .withIndex("by_status", (q) => q.eq("status", "pending"))
      .take(100);
    for (const row of pending) {
      if ((row.lastAttemptAt ?? row._creationTime) < cutoff) {
        await ctx.scheduler.runAfter(0, internal.outbox.dispatch, { outboxId: row._id });
      }
    }
  },
});

export const listFailed = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const rows = await ctx.db
      .query("outbox")
      .withIndex("by_status", (q) => q.eq("status", "failed"))
      .order("desc")
      .take(50);
    return rows.map((r) => ({
      _id: r._id,
      eventType: r.eventType,
      attempts: r.attempts,
      lastError: r.lastError ?? null,
      failedAt: r._creationTime,
    }));
  },
});

export const retry = mutation({
  args: { outboxId: v.id("outbox") },
  handler: async (ctx, { outboxId }) => {
    await requireAdmin(ctx);
    const row = await ctx.db.get(outboxId);
    if (!row) throw new ConvexError({ code: "NOT_FOUND", message: "Event not found." });
    if (row.status !== "failed") {
      throw new ConvexError({ code: "CONFLICT", message: "Only failed events can be retried." });
    }
    await ctx.db.patch(outboxId, { status: "pending", attempts: 0, lastAttemptAt: Date.now() });
    await ctx.scheduler.runAfter(0, internal.outbox.dispatch, { outboxId: outboxId as Id<"outbox"> });
  },
});
