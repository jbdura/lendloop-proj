import { ConvexError } from "convex/values";
import type { Doc } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";

type Ctx = QueryCtx | MutationCtx;

export async function getCurrentUser(ctx: Ctx): Promise<Doc<"users"> | null> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) return null;
  return await ctx.db
    .query("users")
    .withIndex("by_token", (q) =>
      q.eq("tokenIdentifier", identity.tokenIdentifier),
    )
    .unique();
}

export async function requireUser(ctx: Ctx): Promise<Doc<"users">> {
  const user = await getCurrentUser(ctx);
  if (!user) {
    throw new ConvexError({ code: "UNAUTHENTICATED", message: "Sign in to continue." });
  }
  return user;
}

export async function requireAdmin(ctx: Ctx): Promise<Doc<"users">> {
  const user = await requireUser(ctx);
  if (user.role !== "admin") {
    throw new ConvexError({ code: "FORBIDDEN", message: "Admin access required." });
  }
  return user;
}

// Strict ownership: used for edit. Admins don't get edit rights on other people's listings.
export function assertToolOwner(user: Doc<"users">, tool: Doc<"tools">) {
  if (tool.ownerId !== user._id) {
    throw new ConvexError({ code: "FORBIDDEN", message: "You can only change your own listings." });
  }
}

// Delete is the one action admins may perform on any listing.
export function assertCanRemoveTool(user: Doc<"users">, tool: Doc<"tools">) {
  if (user.role !== "admin" && tool.ownerId !== user._id) {
    throw new ConvexError({ code: "FORBIDDEN", message: "You can only remove your own listings." });
  }
}
