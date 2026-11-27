import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { getCurrentUser, requireAdmin } from "./lib/auth";

// Called once by the client after sign-in. Takes no arguments, so a client can't pick its own role.
export const store = mutation({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      throw new ConvexError({ code: "UNAUTHENTICATED", message: "Sign in to continue." });
    }

    const existing = await getCurrentUser(ctx);
    const email = identity.email ?? "";
    const name = identity.name ?? email;

    if (existing) {
      if (existing.email !== email || existing.name !== name) {
        await ctx.db.patch(existing._id, { email, name });
      }
      return existing._id; // the role is never changed here
    }

    const bootstrap = process.env.BOOTSTRAP_ADMIN_EMAIL?.toLowerCase();
    const isBootstrapAdmin =
      identity.emailVerified === true &&
      bootstrap !== undefined &&
      email.toLowerCase() === bootstrap;

    return await ctx.db.insert("users", {
      tokenIdentifier: identity.tokenIdentifier,
      email,
      name,
      role: isBootstrapAdmin ? "admin" : "user",
      trustedLender: false,
    });
  },
});

export const me = query({
  args: {},
  handler: async (ctx) => {
    const user = await getCurrentUser(ctx);
    if (!user) return null;
    return { _id: user._id, name: user.name, email: user.email, role: user.role, trustedLender: user.trustedLender };
  },
});

// Admin only. Emails are included here because the admin needs to tell lenders apart.
export const listForAdmin = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const users = await ctx.db.query("users").take(500);
    return users.map((u) => ({
      _id: u._id,
      name: u.name,
      email: u.email,
      role: u.role,
      trustedLender: u.trustedLender,
    }));
  },
});

export const setTrustedLender = mutation({
  args: { userId: v.id("users"), trusted: v.boolean() },
  handler: async (ctx, { userId, trusted }) => {
    await requireAdmin(ctx);
    const target = await ctx.db.get(userId);
    if (!target) throw new ConvexError({ code: "NOT_FOUND", message: "User not found." });
    await ctx.db.patch(userId, { trustedLender: trusted });
  },
});
