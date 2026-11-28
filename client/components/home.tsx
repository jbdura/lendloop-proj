"use client";

import { AuthLoading, Authenticated, Unauthenticated } from "convex/react";
import { BrowseBoard } from "@/components/browse-board";
import { PublicBoard } from "@/components/public-board";
import { RequireUser } from "@/components/require-user";

export function HomeView() {
  return (
    <>
      <AuthLoading>
        <p className="py-16 text-center text-sm text-muted-foreground">Loading…</p>
      </AuthLoading>
      <Unauthenticated>
        <PublicBoard />
      </Unauthenticated>
      <Authenticated>
        <RequireUser>
          <BrowseBoard />
        </RequireUser>
      </Authenticated>
    </>
  );
}
