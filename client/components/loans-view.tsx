"use client";

import { useQuery } from "convex/react";
import { LoanCard, type Loan, type Perspective } from "@/components/loan-card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api } from "@/convex/_generated/api";

export function LoanList({
  loans,
  perspective,
  empty,
}: {
  loans: Loan[] | undefined;
  perspective: Perspective;
  empty: string;
}) {
  if (loans === undefined) return <p className="text-sm text-muted-foreground">Loading…</p>;
  if (loans.length === 0) return <p className="py-10 text-center text-sm text-muted-foreground">{empty}</p>;
  return (
    <div className="grid gap-3 md:grid-cols-2">
      {loans.map((loan) => (
        <LoanCard key={loan._id} loan={loan} perspective={perspective} />
      ))}
    </div>
  );
}

export function LoansView() {
  const mine = useQuery(api.loans.listMine);
  const incoming = useQuery(api.loans.listIncoming);
  const pendingIncoming = incoming?.filter((l) => l.status === "pending").length ?? 0;

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="font-heading text-xl font-semibold">Loans</h1>
        <p className="text-sm text-muted-foreground">Tools you&apos;re borrowing, and requests for your tools.</p>
      </div>

      <Tabs defaultValue="incoming">
        <TabsList>
          <TabsTrigger value="incoming">
            Requests for my tools
            {pendingIncoming > 0 && <Badge variant="destructive">{pendingIncoming}</Badge>}
          </TabsTrigger>
          <TabsTrigger value="mine">My requests</TabsTrigger>
        </TabsList>
        <TabsContent value="incoming" className="pt-3">
          <LoanList
            loans={incoming}
            perspective="owner"
            empty="No one has asked to borrow your tools yet."
          />
        </TabsContent>
        <TabsContent value="mine" className="pt-3">
          <LoanList
            loans={mine}
            perspective="borrower"
            empty="You haven't requested anything. Browse the board to find a tool."
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
