import { ConvexError, v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query, type QueryCtx } from "./_generated/server";
import { assertCanRemoveTool, assertToolOwner, requireUser } from "./lib/auth";
import { todayISO } from "./lib/dates";
import { enqueueLoanEvent } from "./lib/outbox";
import { category, condition } from "./schema";

const MAX_LIST = 200;

function cleanText(value: string, field: string, min: number, max: number): string {
  const trimmed = value.trim();
  if (trimmed.length < min || trimmed.length > max) {
    throw new ConvexError({
      code: "BAD_REQUEST",
      message: `${field} must be between ${min} and ${max} characters.`,
    });
  }
  return trimmed;
}

// Approved loans are the only ones that book a tool. Returned, declined, and cancelled loans are gone.
async function approvedLoans(ctx: QueryCtx): Promise<Doc<"loans">[]> {
  return await ctx.db
    .query("loans")
    .withIndex("by_status_and_end", (q) => q.eq("status", "approved"))
    .collect();
}

// A tool is "on loan" while an approved, unreturned loan has started. Overdue loans stay in that set
// until the owner marks them returned, because the tool is still out. Approved loans that start
// later are listed as upcoming bookings.
function summarize(approved: Doc<"loans">[]) {
  const today = todayISO();
  const current = new Map<Id<"tools">, string>(); // tool -> end date of the loan that is out now
  const upcoming = new Map<Id<"tools">, { startDate: string; endDate: string }[]>();
  for (const l of approved) {
    if (l.startDate <= today) {
      const known = current.get(l.toolId);
      if (known === undefined || l.endDate > known) current.set(l.toolId, l.endDate);
    } else {
      const ranges = upcoming.get(l.toolId) ?? [];
      ranges.push({ startDate: l.startDate, endDate: l.endDate });
      upcoming.set(l.toolId, ranges);
    }
  }
  for (const ranges of upcoming.values()) ranges.sort((a, b) => a.startDate.localeCompare(b.startDate));
  return { current, upcoming };
}

// Public: name and category only. No ids, owners, or descriptions leave the server.
export const listPublic = query({
  args: {},
  handler: async (ctx) => {
    const [tools, approved] = await Promise.all([
      ctx.db.query("tools").order("desc").take(MAX_LIST),
      approvedLoans(ctx),
    ]);
    const { current } = summarize(approved);
    return tools
      .filter((t) => !current.has(t._id))
      .map((t) => ({ name: t.name, category: t.category }));
  },
});

async function withAvailability(ctx: QueryCtx, tools: Doc<"tools">[], viewerId: Id<"users">) {
  const { current, upcoming } = summarize(await approvedLoans(ctx));

  // The viewer's own open requests, so a card can say "Requested" instead of offering a second one.
  const myOpen = new Map<Id<"tools">, "pending" | "approved">();
  const myLoans = await ctx.db
    .query("loans")
    .withIndex("by_borrower", (q) => q.eq("borrowerId", viewerId))
    .take(500);
  for (const l of myLoans) {
    if (l.status === "pending" || l.status === "approved") myOpen.set(l.toolId, l.status);
  }
  const owners = new Map<Id<"users">, Doc<"users"> | null>();
  for (const t of tools) {
    if (!owners.has(t.ownerId)) owners.set(t.ownerId, await ctx.db.get(t.ownerId));
  }
  return tools.map((t) => {
    const owner = owners.get(t.ownerId);
    return {
      _id: t._id,
      name: t.name,
      category: t.category,
      condition: t.condition,
      description: t.description,
      availability: current.has(t._id) ? ("on_loan" as const) : ("available" as const),
      onLoanUntil: current.get(t._id) ?? null,
      booked: upcoming.get(t._id) ?? [],
      myLoanStatus: myOpen.get(t._id) ?? null,
      isMine: t.ownerId === viewerId,
      ownerName: owner?.name ?? "Unknown",
      ownerTrusted: owner?.trustedLender ?? false,
    };
  });
}

export const list = query({
  args: { category: v.optional(category) },
  handler: async (ctx, { category: selected }) => {
    const user = await requireUser(ctx);
    const tools =
      selected === undefined
        ? await ctx.db.query("tools").order("desc").take(MAX_LIST)
        : await ctx.db
            .query("tools")
            .withIndex("by_category", (q) => q.eq("category", selected))
            .order("desc")
            .take(MAX_LIST);
    return await withAvailability(ctx, tools, user._id);
  },
});

export const listMine = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const tools = await ctx.db
      .query("tools")
      .withIndex("by_owner", (q) => q.eq("ownerId", user._id))
      .order("desc")
      .take(MAX_LIST);
    return await withAvailability(ctx, tools, user._id);
  },
});

// Dates already taken by approved loans, so the request form can warn before submitting.
export const bookedRanges = query({
  args: { toolId: v.id("tools") },
  handler: async (ctx, { toolId }) => {
    await requireUser(ctx);
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_tool", (q) => q.eq("toolId", toolId))
      .collect();
    return loans
      .filter((l) => l.status === "approved")
      .map((l) => ({ startDate: l.startDate, endDate: l.endDate }));
  },
});

export const create = mutation({
  args: {
    name: v.string(),
    category,
    condition,
    description: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    return await ctx.db.insert("tools", {
      ownerId: user._id,
      name: cleanText(args.name, "Name", 2, 80),
      category: args.category,
      condition: args.condition,
      description: cleanText(args.description, "Description", 1, 500),
    });
  },
});

export const update = mutation({
  args: {
    toolId: v.id("tools"),
    name: v.string(),
    category,
    condition,
    description: v.string(),
  },
  handler: async (ctx, { toolId, ...fields }) => {
    const user = await requireUser(ctx);
    const tool = await ctx.db.get(toolId);
    if (!tool) throw new ConvexError({ code: "NOT_FOUND", message: "Listing not found." });
    assertToolOwner(user, tool);
    await ctx.db.patch(toolId, {
      name: cleanText(fields.name, "Name", 2, 80),
      category: fields.category,
      condition: fields.condition,
      description: cleanText(fields.description, "Description", 1, 500),
    });
  },
});

export const remove = mutation({
  args: { toolId: v.id("tools") },
  handler: async (ctx, { toolId }) => {
    const user = await requireUser(ctx);
    const tool = await ctx.db.get(toolId);
    if (!tool) throw new ConvexError({ code: "NOT_FOUND", message: "Listing not found." });
    assertCanRemoveTool(user, tool);

    const loans = await ctx.db
      .query("loans")
      .withIndex("by_tool", (q) => q.eq("toolId", toolId))
      .collect();
    const open = loans.filter((l) => l.status === "pending" || l.status === "approved");

    // Owners must get the tool back first. Admins can remove a listing regardless (for example, an
    // abusive one) and the open loans are withdrawn.
    const hasApproved = open.some((l) => l.status === "approved");
    if (hasApproved && user.role !== "admin") {
      throw new ConvexError({
        code: "CONFLICT",
        message: "Mark the active loan as returned before removing this listing.",
      });
    }

    for (const loan of open) {
      await ctx.db.patch(loan._id, { status: "cancelled" });
      await enqueueLoanEvent(ctx, loan._id, "loan.withdrawn");
    }
    await ctx.db.delete(toolId);
  },
});
