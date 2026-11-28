import type { FunctionReturnType } from "convex/server";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import type { api } from "@/convex/_generated/api";
import { categoryLabel, conditionLabel } from "@/lib/format";

export type Tool = FunctionReturnType<typeof api.tools.list>[number];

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
            {tool.availability === "available" ? "Available" : "On loan"}
          </Badge>
          {showOwner && (
            <>
              <span className="text-xs text-muted-foreground">
                {tool.isMine ? "Your listing" : `Owner: ${tool.ownerName}`}
              </span>
              {tool.ownerTrusted && <Badge variant="outline">Trusted lender</Badge>}
            </>
          )}
        </div>
      </CardContent>
      {actions && <CardFooter className="gap-2">{actions}</CardFooter>}
    </Card>
  );
}
