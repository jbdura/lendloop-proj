"use client";

import { SignInButton } from "@clerk/nextjs";
import { useConvexAuth, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { createContext, useContext, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { api } from "@/convex/_generated/api";

export type Me = NonNullable<FunctionReturnType<typeof api.users.me>>;

const MeContext = createContext<Me | null>(null);

export function useMe(): Me {
  const me = useContext(MeContext);
  if (!me) throw new Error("useMe must be used inside <RequireUser>.");
  return me;
}

function Notice({ children }: { children: ReactNode }) {
  return <div className="flex flex-col items-center gap-3 py-16 text-center text-sm text-muted-foreground">{children}</div>;
}

// Renders its children only once the person is signed in and their Convex user row exists. The
// other queries throw until that row exists, so nothing below this component runs earlier.
export function RequireUser({ children, adminOnly = false }: { children: ReactNode; adminOnly?: boolean }) {
  const { isLoading, isAuthenticated } = useConvexAuth();
  const me = useQuery(api.users.me);

  if (isLoading) return <Notice>Loading…</Notice>;

  if (!isAuthenticated) {
    return (
      <Notice>
        <p>Sign in to lend or borrow tools.</p>
        <SignInButton mode="modal">
          <Button>Sign in</Button>
        </SignInButton>
      </Notice>
    );
  }

  if (!me) return <Notice>Setting up your account…</Notice>;
  if (adminOnly && me.role !== "admin") return <Notice>This page is for admins.</Notice>;

  return <MeContext.Provider value={me}>{children}</MeContext.Provider>;
}
