"use client";

import { useMutation } from "convex/react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { NativeSelect } from "@/components/native-select";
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
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/convex/_generated/api";
import { CATEGORIES, CONDITIONS, errorMessage, type CategoryValue, type ConditionValue } from "@/lib/format";

// Creates a listing, or edits one when `tool` is given. Mount it only while it's open.
export function ToolFormDialog({ tool, onClose }: { tool?: Tool; onClose: () => void }) {
  const create = useMutation(api.tools.create);
  const update = useMutation(api.tools.update);

  const [name, setName] = useState(tool?.name ?? "");
  const [category, setCategory] = useState<CategoryValue>(tool?.category ?? "power-tools");
  const [condition, setCondition] = useState<ConditionValue>(tool?.condition ?? "good");
  const [description, setDescription] = useState(tool?.description ?? "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (tool) {
        await update({ toolId: tool._id, name, category, condition, description });
        toast.success("Listing updated.");
      } else {
        await create({ name, category, condition, description });
        toast.success("Tool listed.");
      }
      onClose();
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{tool ? "Edit listing" : "List a tool"}</DialogTitle>
          <DialogDescription>Neighbors see the name, category, condition, and description.</DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="grid gap-4">
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="tool-name">Name</FieldLabel>
              <Input
                id="tool-name"
                required
                minLength={2}
                maxLength={80}
                placeholder="Cordless drill"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field>
                <FieldLabel htmlFor="tool-category">Category</FieldLabel>
                <NativeSelect
                  id="tool-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as CategoryValue)}
                >
                  {CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
              <Field>
                <FieldLabel htmlFor="tool-condition">Condition</FieldLabel>
                <NativeSelect
                  id="tool-condition"
                  value={condition}
                  onChange={(e) => setCondition(e.target.value as ConditionValue)}
                >
                  {CONDITIONS.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
            </div>
            <Field>
              <FieldLabel htmlFor="tool-description">Description</FieldLabel>
              <Textarea
                id="tool-description"
                required
                maxLength={500}
                rows={4}
                placeholder="Battery and charger included. Please return it charged."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
              <FieldDescription>{description.length}/500</FieldDescription>
            </Field>
          </FieldGroup>

          {error && <FieldError>{error}</FieldError>}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? "Saving…" : "Save"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
