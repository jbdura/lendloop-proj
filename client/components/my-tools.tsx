"use client";

import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { toast } from "sonner";
import { ToolCard, type Tool } from "@/components/tool-card";
import { ToolFormDialog } from "@/components/tool-form-dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { api } from "@/convex/_generated/api";
import { errorMessage } from "@/lib/format";

export function MyTools() {
  const tools = useQuery(api.tools.listMine);
  const remove = useMutation(api.tools.remove);

  const [editing, setEditing] = useState<Tool | "new" | null>(null);
  const [removing, setRemoving] = useState<Tool | null>(null);

  async function confirmRemove() {
    if (!removing) return;
    const tool = removing;
    setRemoving(null);
    try {
      await remove({ toolId: tool._id });
      toast.success(`${tool.name} removed.`);
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-heading text-xl font-semibold">My tools</h1>
          <p className="text-sm text-muted-foreground">The tools you lend out.</p>
        </div>
        <Button onClick={() => setEditing("new")}>List a tool</Button>
      </div>

      {tools === undefined && <p className="text-sm text-muted-foreground">Loading…</p>}
      {tools?.length === 0 && (
        <p className="py-10 text-center text-sm text-muted-foreground">
          You haven&apos;t listed anything yet. Add a tool and neighbors can request it.
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {tools?.map((tool) => (
          <ToolCard
            key={tool._id}
            tool={tool}
            actions={
              <>
                <Button size="sm" variant="outline" onClick={() => setEditing(tool)}>
                  Edit
                </Button>
                <Button size="sm" variant="destructive" onClick={() => setRemoving(tool)}>
                  Remove
                </Button>
              </>
            }
          />
        ))}
      </div>

      {editing && (
        <ToolFormDialog
          key={editing === "new" ? "new" : editing._id}
          tool={editing === "new" ? undefined : editing}
          onClose={() => setEditing(null)}
        />
      )}

      <AlertDialog open={removing !== null} onOpenChange={(open) => !open && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove {removing?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              Pending requests for it are cancelled and the borrowers are notified. If the tool is out on an
              approved loan, mark that loan as returned first.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={confirmRemove}>
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
