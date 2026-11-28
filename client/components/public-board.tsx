"use client";

import { SignInButton } from "@clerk/nextjs";
import { useQuery } from "convex/react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { api } from "@/convex/_generated/api";
import { categoryLabel } from "@/lib/format";

// What a signed-out visitor sees: names and categories of tools that are free right now.
export function PublicBoard() {
  const tools = useQuery(api.tools.listPublic);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col items-start gap-3 py-6">
        <h1 className="font-heading text-2xl font-semibold">Borrow tools from your neighbors</h1>
        <p className="max-w-xl text-muted-foreground">
          LendLoop is a neighborhood board for lending tools. Sign in to request one, or list your own.
        </p>
        <SignInButton mode="modal">
          <Button size="lg">Sign in to lend or borrow</Button>
        </SignInButton>
      </div>

      <section className="flex flex-col gap-3">
        <h2 className="font-heading text-base font-medium">Available now</h2>
        {tools === undefined && <p className="text-sm text-muted-foreground">Loading…</p>}
        {tools?.length === 0 && <p className="text-sm text-muted-foreground">Nothing is listed yet.</p>}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {tools?.map((tool, i) => (
            <Card key={`${tool.name}-${i}`} size="sm">
              <CardHeader>
                <CardTitle>{tool.name}</CardTitle>
                <div>
                  <Badge variant="secondary">{categoryLabel(tool.category)}</Badge>
                </div>
              </CardHeader>
            </Card>
          ))}
        </div>
      </section>
    </div>
  );
}
