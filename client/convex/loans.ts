import { ConvexError, v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { requireAdmin, requireUser } from "./lib/auth";
import { assertValidNewRange, daysBetween, rangesOverlap, todayISO } from "./lib/dates";
import { enqueueLoanEvent } from "./lib/outbox";

const MAX_LIST = 200;

function fail(code: string, message: string): never {
  throw new ConvexError({ code, message });
}

async function getLoan(ctx: MutationCtx, loanId: Id<"loans">): Promise<Doc<"loans">> {
  const loan = await ctx.db.get(loanId);
  if (!loan) fail("NOT_FOUND", "Request not found.");
  return loan;
}

// Only approved loans block a date range. Pending requests don't, so an owner can pick between them.
async function assertNoApprovedOverlap(
  ctx: MutationCtx,
  toolId: Id<"tools">,
  startDate: string,
  endDate: string,
  ignoreLoanId?: Id<"loans">,
) {
  const loans = await ctx.db
    .query("loans")
    .withIndex("by_tool", (q) => q.eq("toolId", toolId))
    .collect();

  // A tool that is past its end date and not marked returned is still with the last borrower, so
  // nobody can book it until the owner confirms it's back.
  const today = todayISO();
  if (loans.some((l) => l.status === "approved" && l._id !== ignoreLoanId && l.endDate < today)) {
    fail("CONFLICT", "The last borrower hasn't returned this tool yet.");
  }

  const clash = loans.find(
    (l) =>
      l.status === "approved" &&
      l._id !== ignoreLoanId &&
      rangesOverlap(startDate, endDate, l.startDate, l.endDate),
  );
  if (clash) {
    fail("CONFLICT", `This tool is already booked from ${clash.startDate} to ${clash.endDate}.`);
  }
}

// A borrower has at most one open request per tool: pending, or approved and not yet returned.
async function assertNoOpenLoanByBorrower(ctx: MutationCtx, toolId: Id<"tools">, borrowerId: Id<"users">) {
  const loans = await ctx.db
    .query("loans")
    .withIndex("by_tool", (q) => q.eq("toolId", toolId))
    .collect();
  const open = loans.find(
    (l) => l.borrowerId === borrowerId && (l.status === "pending" || l.status === "approved"),
  );
  if (open) {
    fail(
      "CONFLICT",
      open.status === "pending"
        ? "You already have a pending request for this tool."
        : "You're already borrowing this tool.",
    );
  }
}

export const request = mutation({
  args: { toolId: v.id("tools"), startDate: v.string(), endDate: v.string() },
  handler: async (ctx, { toolId, startDate, endDate }) => {
    const user = await requireUser(ctx);
    assertValidNewRange(startDate, endDate);

    const tool = await ctx.db.get(toolId);
    if (!tool) fail("NOT_FOUND", "Listing not found.");
    if (tool.ownerId === user._id) fail("BAD_REQUEST", "You can't borrow your own tool.");

    await assertNoOpenLoanByBorrower(ctx, toolId, user._id);
    await assertNoApprovedOverlap(ctx, toolId, startDate, endDate);

    const loanId = await ctx.db.insert("loans", {
      toolId,
      toolName: tool.name,
      ownerId: tool.ownerId,
      borrowerId: user._id,
      startDate,
      endDate,
      status: "pending",
    });
    await enqueueLoanEvent(ctx, loanId, "loan.requested");
    return loanId;
  },
});

export const approve = mutation({
  args: { loanId: v.id("loans") },
  handler: async (ctx, { loanId }) => {
    const user = await requireUser(ctx);
    const loan = await getLoan(ctx, loanId);
    if (loan.ownerId !== user._id) fail("FORBIDDEN", "Only the tool's owner can approve a request.");
    if (loan.status !== "pending") fail("CONFLICT", "Only pending requests can be approved.");
    if (loan.endDate < todayISO()) fail("CONFLICT", "This request's dates have already passed.");

    // Re-check at approval time: another request may have been approved since this one was created.
    await assertNoApprovedOverlap(ctx, loan.toolId, loan.startDate, loan.endDate, loan._id);

    await ctx.db.patch(loanId, { status: "approved" });
    await enqueueLoanEvent(ctx, loanId, "loan.approved");
  },
});

export const decline = mutation({
  args: { loanId: v.id("loans") },
  handler: async (ctx, { loanId }) => {
    const user = await requireUser(ctx);
    const loan = await getLoan(ctx, loanId);
    if (loan.ownerId !== user._id) fail("FORBIDDEN", "Only the tool's owner can decline a request.");
    if (loan.status !== "pending") fail("CONFLICT", "Only pending requests can be declined.");

    await ctx.db.patch(loanId, { status: "declined" });
    await enqueueLoanEvent(ctx, loanId, "loan.declined");
  },
});

// The borrower can withdraw a pending request. Once the owner approves, the loan is a commitment:
// the owner ends it by marking the tool returned.
export const cancel = mutation({
  args: { loanId: v.id("loans") },
  handler: async (ctx, { loanId }) => {
    const user = await requireUser(ctx);
    const loan = await getLoan(ctx, loanId);
    if (loan.borrowerId !== user._id) fail("FORBIDDEN", "Only the borrower can cancel a request.");

    if (loan.status !== "pending") {
      fail(
        "CONFLICT",
        loan.status === "approved"
          ? "An approved loan can't be cancelled. Ask the owner to mark it returned."
          : "This request can no longer be cancelled.",
      );
    }
    await ctx.db.patch(loanId, { status: "cancelled" });
    await enqueueLoanEvent(ctx, loanId, "loan.cancelled");
  },
});

export const markReturned = mutation({
  args: { loanId: v.id("loans") },
  handler: async (ctx, { loanId }) => {
    const user = await requireUser(ctx);
    const loan = await getLoan(ctx, loanId);
    if (loan.ownerId !== user._id) fail("FORBIDDEN", "Only the tool's owner can mark it as returned.");
    if (loan.status !== "approved") fail("CONFLICT", "Only approved loans can be marked as returned.");

    await ctx.db.patch(loanId, { status: "returned", returnedAt: Date.now() });
    await enqueueLoanEvent(ctx, loanId, "loan.returned");
  },
});

// Names only. Emails stay on the server and go to n8n only as the recipient of a notification.
async function present(ctx: QueryCtx, loan: Doc<"loans">) {
  const [owner, borrower, events] = await Promise.all([
    ctx.db.get(loan.ownerId),
    ctx.db.get(loan.borrowerId),
    ctx.db
      .query("automationEvents")
      .withIndex("by_loan", (q) => q.eq("loanId", loan._id))
      .order("desc")
      .take(3),
  ]);
  const today = todayISO();
  const isOverdue = loan.status === "approved" && loan.endDate < today;
  return {
    _id: loan._id,
    toolId: loan.toolId,
    toolName: loan.toolName,
    startDate: loan.startDate,
    endDate: loan.endDate,
    status: loan.status,
    returnedAt: loan.returnedAt ?? null,
    ownerName: owner?.name ?? "Unknown",
    borrowerName: borrower?.name ?? "Unknown",
    isOverdue,
    daysOverdue: isOverdue ? daysBetween(loan.endDate, today) : 0,
    activity: events.map((e) => ({ kind: e.kind, status: e.status, at: e._creationTime })),
  };
}

export const listMine = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_borrower", (q) => q.eq("borrowerId", user._id))
      .order("desc")
      .take(MAX_LIST);
    return await Promise.all(loans.map((l) => present(ctx, l)));
  },
});

export const listIncoming = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_owner", (q) => q.eq("ownerId", user._id))
      .order("desc")
      .take(MAX_LIST);
    return await Promise.all(loans.map((l) => present(ctx, l)));
  },
});

export const listAll = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const loans = await ctx.db.query("loans").order("desc").take(MAX_LIST);
    return await Promise.all(loans.map((l) => present(ctx, l)));
  },
});
