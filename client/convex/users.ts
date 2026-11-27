import { ConvexError } from "convex/values";
import { mutation, query } from "./_generated/server";
import { getCurrentUser } from "./lib/auth";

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
  handler: async (ctx) => getCurrentUser(ctx),
});
