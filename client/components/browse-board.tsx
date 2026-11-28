"use client";

import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { toast } from "sonner";
import { NativeSelect } from "@/components/native-select";
import { RequestDialog } from "@/components/request-dialog";
import { useMe } from "@/components/require-user";
import { ToolCard, type Tool } from "@/components/tool-card";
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
import { Input } from "@/components/ui/input";
import { api } from "@/convex/_generated/api";
import { CATEGORIES, errorMessage, type CategoryValue } from "@/lib/format";

export function BrowseBoard() {
  const me = useMe();
  const remove = useMutation(api.tools.remove);
  const [category, setCategory] = useState<"" | CategoryValue>("");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Tool | null>(null);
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

  const tools = useQuery(api.tools.list, category ? { category } : {});

  const q = search.trim().toLowerCase();
  const visible = tools?.filter(
    (t) => !q || t.name.toLowerCase().includes(q) || t.description.toLowerCase().includes(q),
  );

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="font-heading text-xl font-semibold">Browse tools</h1>
        <p className="text-sm text-muted-foreground">Borrow from your neighbors, and lend your own.</p>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row">
        <Input
          type="search"
          placeholder="Search by name or description"
          aria-label="Search tools"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="sm:max-w-xs"
        />
        <NativeSelect
          aria-label="Filter by category"
          value={category}
          onChange={(e) => setCategory(e.target.value as "" | CategoryValue)}
          className="sm:w-48"
        >
          <option value="">All categories</option>
          {CATEGORIES.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </NativeSelect>
      </div>

      {visible === undefined && <p className="text-sm text-muted-foreground">Loading tools…</p>}
      {visible?.length === 0 && (
        <p className="py-10 text-center text-sm text-muted-foreground">
          No tools match. Try another category, or list one from the My tools page.
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {visible?.map((tool) => (
          <ToolCard
            key={tool._id}
            tool={tool}
            showOwner
            actions={
              tool.isMine ? undefined : (
                <>
                  {!tool.myLoanStatus && (
                    <Button size="sm" onClick={() => setSelected(tool)}>
                      Request to borrow
                    </Button>
                  )}
                  {me.role === "admin" && (
                    <Button size="sm" variant="destructive" onClick={() => setRemoving(tool)}>
                      Remove
                    </Button>
                  )}
                </>
              )
            }
          />
        ))}
      </div>

      {selected && <RequestDialog key={selected._id} tool={selected} onClose={() => setSelected(null)} />}

      <AlertDialog open={removing !== null} onOpenChange={(open) => !open && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove {removing?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              This is an admin action. Open requests for the tool are withdrawn and the borrowers are notified.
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
