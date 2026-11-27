import { v } from "convex/values";
import { internalMutation, internalQuery } from "./_generated/server";
import { daysBetween, todayISO } from "./lib/dates";

export type OverdueLoan = {
  loanId: string;
  idempotencyKey: string;
  toolName: string;
  endDate: string;
  daysOverdue: number;
  borrower: { name: string; email: string };
};

// Approved loans past their end date that haven't had a reminder sent today. The key is
// one-per-loan-per-day, so n8n can retry a run without sending a second reminder.
export const overdueLoans = internalQuery({
  args: {},
  handler: async (ctx): Promise<OverdueLoan[]> => {
    const today = todayISO();
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_status_and_end", (q) => q.eq("status", "approved").lt("endDate", today))
      .take(200);

    const result: OverdueLoan[] = [];
    for (const loan of loans) {
      const idempotencyKey = `reminder:${loan._id}:${today}`;
      const existing = await ctx.db
        .query("automationEvents")
        .withIndex("by_key", (q) => q.eq("idempotencyKey", idempotencyKey))
        .first();
      if (existing?.status === "sent") continue;

      const borrower = await ctx.db.get(loan.borrowerId);
      if (!borrower) continue;
      result.push({
        loanId: loan._id,
        idempotencyKey,
        toolName: loan.toolName,
        endDate: loan.endDate,
        daysOverdue: daysBetween(loan.endDate, today),
        borrower: { name: borrower.name, email: borrower.email },
      });
    }
    return result;
  },
});

const ALLOWED_STATUS = new Set(["sent", "failed"]);

// Idempotent write-back. The same key never creates a second row. The one allowed change is
// failed -> sent, so a successful retry corrects the record.
export const recordEvent = internalMutation({
  args: {
    idempotencyKey: v.string(),
    loanId: v.string(),
    kind: v.union(v.literal("notification"), v.literal("reminder")),
    status: v.string(),
  },
  handler: async (ctx, args) => {
    if (args.idempotencyKey.length === 0 || args.idempotencyKey.length > 200) {
      return { ok: false as const, reason: "idempotencyKey must be 1 to 200 characters." };
    }
    if (!ALLOWED_STATUS.has(args.status)) {
      return { ok: false as const, reason: "status must be 'sent' or 'failed'." };
    }
    const loanId = ctx.db.normalizeId("loans", args.loanId);
    if (!loanId || !(await ctx.db.get(loanId))) {
      return { ok: false as const, reason: "Unknown loan." };
    }

    const existing = await ctx.db
      .query("automationEvents")
      .withIndex("by_key", (q) => q.eq("idempotencyKey", args.idempotencyKey))
      .first();
    if (existing) {
      if (existing.status === "failed" && args.status === "sent") {
        await ctx.db.patch(existing._id, { status: "sent" });
        return { ok: true as const, created: false, updated: true };
      }
      return { ok: true as const, created: false, updated: false };
    }

    await ctx.db.insert("automationEvents", {
      loanId,
      kind: args.kind,
      idempotencyKey: args.idempotencyKey,
      status: args.status,
    });
    return { ok: true as const, created: true, updated: false };
  },
});
