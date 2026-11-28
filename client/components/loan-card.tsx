"use client";

import { useMutation } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { api } from "@/convex/_generated/api";
import { errorMessage, formatRange, todayUTC } from "@/lib/format";

export type Loan = FunctionReturnType<typeof api.loans.listMine>[number];
export type Perspective = "borrower" | "owner" | "admin";

const STATUS: Record<Loan["status"], { label: string; variant: "default" | "secondary" | "destructive" | "outline" }> = {
  pending: { label: "Pending", variant: "secondary" },
  approved: { label: "Approved", variant: "default" },
  declined: { label: "Declined", variant: "destructive" },
  cancelled: { label: "Cancelled", variant: "outline" },
  returned: { label: "Returned", variant: "outline" },
};

function activityText(item: Loan["activity"][number]): string {
  const what = item.kind === "reminder" ? "Overdue reminder" : "Notification";
  return `${what} ${item.status}`;
}

export function LoanCard({ loan, perspective }: { loan: Loan; perspective: Perspective }) {
  const approve = useMutation(api.loans.approve);
  const decline = useMutation(api.loans.decline);
  const cancel = useMutation(api.loans.cancel);
  const markReturned = useMutation(api.loans.markReturned);
  const [busy, setBusy] = useState(false);

  async function run(action: () => Promise<unknown>, success: string) {
    setBusy(true);
    try {
      await action();
      toast.success(success);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const status = STATUS[loan.status];
  const id = loan._id;
  const canCancel =
    perspective === "borrower" &&
    (loan.status === "pending" || (loan.status === "approved" && loan.startDate > todayUTC()));

  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>{loan.toolName}</CardTitle>
        <CardDescription>
          {formatRange(loan.startDate, loan.endDate)}
          {perspective === "borrower" && ` · Owner: ${loan.ownerName}`}
          {perspective === "owner" && ` · Borrower: ${loan.borrowerName}`}
          {perspective === "admin" && ` · ${loan.borrowerName} from ${loan.ownerName}`}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant={status.variant}>{status.label}</Badge>
          {loan.isOverdue && (
            <Badge variant="destructive">
              {loan.daysOverdue} {loan.daysOverdue === 1 ? "day" : "days"} overdue
            </Badge>
          )}
        </div>

        {loan.activity.length > 0 && (
          <p className="text-xs text-muted-foreground">
            Automation: {loan.activity.map(activityText).join(" · ")}
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          {perspective === "owner" && loan.status === "pending" && (
            <>
              <Button size="sm" disabled={busy} onClick={() => run(() => approve({ loanId: id }), "Request approved.")}>
                Approve
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => run(() => decline({ loanId: id }), "Request declined.")}
              >
                Decline
              </Button>
            </>
          )}
          {perspective === "owner" && loan.status === "approved" && (
            <Button
              size="sm"
              disabled={busy}
              onClick={() => run(() => markReturned({ loanId: id }), "Marked as returned.")}
            >
              Mark returned
            </Button>
          )}
          {canCancel && (
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => run(() => cancel({ loanId: id }), "Request cancelled.")}
            >
              Cancel request
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
