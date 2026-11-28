"use client";

import { useMutation, useQuery } from "convex/react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import type { Tool } from "@/components/tool-card";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { api } from "@/convex/_generated/api";
import { errorMessage, formatRange, todayUTC } from "@/lib/format";

// Mount this only while a tool is selected, so every open starts with an empty form.
export function RequestDialog({ tool, onClose }: { tool: Tool; onClose: () => void }) {
  const booked = useQuery(api.tools.bookedRanges, { toolId: tool._id });
  const request = useMutation(api.loans.request);
  const today = todayUTC();

  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await request({ toolId: tool._id, startDate, endDate });
      toast.success(`Request sent. ${tool.ownerName} gets a notification.`);
      onClose();
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  const sorted = booked ? [...booked].sort((a, b) => a.startDate.localeCompare(b.startDate)) : undefined;

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Borrow {tool.name}</DialogTitle>
          <DialogDescription>
            Pick the dates you need it. {tool.ownerName} decides whether to approve. A loan can last up to 60
            days.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="grid gap-4">
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="start-date">Start date</FieldLabel>
              <Input
                id="start-date"
                type="date"
                required
                min={today}
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  if (endDate && endDate < e.target.value) setEndDate(e.target.value);
                }}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="end-date">Return by</FieldLabel>
              <Input
                id="end-date"
                type="date"
                required
                min={startDate || today}
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </Field>
          </FieldGroup>

          <div className="text-xs text-muted-foreground">
            {sorted === undefined && "Checking booked dates…"}
            {sorted?.length === 0 && "No dates are booked yet."}
            {sorted && sorted.length > 0 && (
              <>
                <p className="mb-1 font-medium text-foreground">Already booked</p>
                <ul className="list-disc pl-4">
                  {sorted.map((r) => (
                    <li key={`${r.startDate}-${r.endDate}`}>{formatRange(r.startDate, r.endDate)}</li>
                  ))}
                </ul>
              </>
            )}
          </div>

          {error && <FieldError>{error}</FieldError>}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy || !startDate || !endDate}>
              {busy ? "Sending…" : "Send request"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
