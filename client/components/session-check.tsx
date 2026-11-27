"use client";

import { SignInButton, UserButton } from "@clerk/nextjs";
import { useConvexAuth, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Button } from "@/components/ui/button";

// Temporary component to verify auth end to end. Remove it once the real UI exists.
export function SessionCheck() {
  const { isLoading, isAuthenticated } = useConvexAuth();
  const me = useQuery(api.users.me);

  if (isLoading) return <p>Loading…</p>;

  if (!isAuthenticated) {
    return (
      <SignInButton mode="modal">
        <Button>Sign in to lend or borrow</Button>
      </SignInButton>
    );
  }

  return (
    <div className="flex items-center gap-3">
      <UserButton />
      <p>
        {me === undefined
          ? "Loading profile…"
          : me === null
            ? "Signed in, but no user row yet."
            : `${me.email} · role: ${me.role}`}
      </p>
    </div>
  );
}
