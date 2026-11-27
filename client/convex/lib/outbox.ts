import { internal } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";

export type LoanEventType =
  | "loan.requested"
  | "loan.approved"
  | "loan.declined"
  | "loan.cancelled"
  | "loan.returned"
  | "loan.withdrawn";

// Who gets told about each event. The workflow only ever receives this one recipient.
export const EVENT_RECIPIENT: Record<LoanEventType, "owner" | "borrower"> = {
  "loan.requested": "owner",
  "loan.cancelled": "owner",
  "loan.approved": "borrower",
  "loan.declined": "borrower",
  "loan.returned": "borrower",
  "loan.withdrawn": "borrower",
};

// Each event type happens at most once per loan, so `${type}:${loanId}` is a stable event id.
// Call this in the same mutation as the status change, so the state and the event commit together.
export async function enqueueLoanEvent(
  ctx: MutationCtx,
  loanId: Id<"loans">,
  eventType: LoanEventType,
) {
  const eventId = `${eventType}:${loanId}`;
  const existing = await ctx.db
    .query("outbox")
    .withIndex("by_event_id", (q) => q.eq("eventId", eventId))
    .first();
  if (existing) return existing._id;

  const outboxId = await ctx.db.insert("outbox", {
    eventId,
    loanId,
    eventType,
    status: "pending",
    attempts: 0,
  });
  await ctx.scheduler.runAfter(0, internal.outbox.dispatch, { outboxId });
  return outboxId;
}
