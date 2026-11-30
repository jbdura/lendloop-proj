import type { FunctionReturnType } from "convex/server";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import type { api } from "@/convex/_generated/api";
import { categoryLabel, conditionLabel, formatDate, formatRange, todayUTC } from "@/lib/format";

export type Tool = FunctionReturnType<typeof api.tools.list>[number];

function availabilityLabel(tool: Tool): string {
  if (tool.availability === "available") return "Available";
  if (tool.onLoanUntil && tool.onLoanUntil < todayUTC()) return "On loan, overdue";
  return tool.onLoanUntil ? `On loan until ${formatDate(tool.onLoanUntil)}` : "On loan";
}

export function ToolCard({
  tool,
  showOwner = false,
  actions,
}: {
  tool: Tool;
  showOwner?: boolean;
  actions?: ReactNode;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{tool.name}</CardTitle>
        <CardDescription>
          {categoryLabel(tool.category)} · {conditionLabel(tool.condition)}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col gap-3">
        <p className="line-clamp-4 text-muted-foreground">{tool.description}</p>

        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant={tool.availability === "available" ? "default" : "secondary"}>
            {availabilityLabel(tool)}
          </Badge>
          {tool.myLoanStatus === "pending" && <Badge variant="outline">You requested this</Badge>}
          {tool.myLoanStatus === "approved" && <Badge>You&apos;re borrowing this</Badge>}
        </div>

        {tool.booked.length > 0 && (
          <p className="text-xs text-muted-foreground">
            Booked: {tool.booked.map((r) => formatRange(r.startDate, r.endDate)).join(", ")}
          </p>
        )}

        {showOwner && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-muted-foreground">
              {tool.isMine ? "Your listing" : `Owner: ${tool.ownerName}`}
            </span>
            {tool.ownerTrusted && <Badge variant="outline">Trusted lender</Badge>}
          </div>
        )}
      </CardContent>
      {actions && <CardFooter className="gap-2">{actions}</CardFooter>}
    </Card>
  );
}
