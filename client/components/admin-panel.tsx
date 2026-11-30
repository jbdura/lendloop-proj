"use client";

import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useState } from "react";
import { toast } from "sonner";
import { LoanList } from "@/components/loans-view";
import { useMe } from "@/components/require-user";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api } from "@/convex/_generated/api";
import { errorMessage } from "@/lib/format";

type AdminUser = FunctionReturnType<typeof api.users.listForAdmin>[number];
type FailedEvent = FunctionReturnType<typeof api.outbox.listFailed>[number];

function UsersTab() {
  const me = useMe();
  const users = useQuery(api.users.listForAdmin);
  const setTrusted = useMutation(api.users.setTrustedLender);
  const [busyId, setBusyId] = useState<string | null>(null);

  async function toggle(user: AdminUser) {
    setBusyId(user._id);
    try {
      await setTrusted({ userId: user._id, trusted: !user.trustedLender });
      toast.success(user.trustedLender ? `${user.name} is no longer a trusted lender.` : `${user.name} is now a trusted lender.`);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusyId(null);
    }
  }

  if (users === undefined) return <p className="text-sm text-muted-foreground">Loading…</p>;

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Name</TableHead>
          <TableHead>Email</TableHead>
          <TableHead>Role</TableHead>
          <TableHead>Trusted lender</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {users.map((user) => (
          <TableRow key={user._id}>
            <TableCell>
              {user.name}
              {user._id === me._id && <span className="text-muted-foreground"> (you)</span>}
            </TableCell>
            <TableCell>{user.email}</TableCell>
            <TableCell>
              <Badge variant={user.role === "admin" ? "default" : "secondary"}>{user.role}</Badge>
            </TableCell>
            <TableCell>
              <Button
                size="sm"
                variant={user.trustedLender ? "default" : "outline"}
                disabled={busyId === user._id}
                onClick={() => toggle(user)}
              >
                {user.trustedLender ? "Trusted" : "Mark trusted"}
              </Button>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function FailedTab() {
  const failed = useQuery(api.outbox.listFailed);
  const retry = useMutation(api.outbox.retry);
  const [busyId, setBusyId] = useState<string | null>(null);

  async function retryEvent(event: FailedEvent) {
    setBusyId(event._id);
    try {
      await retry({ outboxId: event._id });
      toast.success("Retry queued.");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusyId(null);
    }
  }

  if (failed === undefined) return <p className="text-sm text-muted-foreground">Loading…</p>;
  if (failed.length === 0) {
    return <p className="py-10 text-center text-sm text-muted-foreground">No failed notifications.</p>;
  }

  return (
    <div className="flex flex-col gap-2">
      {failed.map((event) => (
        <div key={event._id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3 text-sm">
          <div className="min-w-0">
            <p className="font-medium">
              {event.eventType} <span className="font-normal text-muted-foreground">· {event.attempts} attempts</span>
            </p>
            <p className="truncate text-xs text-muted-foreground">
              {new Date(event.failedAt).toLocaleString()} · {event.lastError ?? "No error recorded"}
            </p>
          </div>
          <Button size="sm" variant="outline" disabled={busyId === event._id} onClick={() => retryEvent(event)}>
            Retry
          </Button>
        </div>
      ))}
    </div>
  );
}

export function AdminPanel() {
  const loans = useQuery(api.loans.listAll);
  const failed = useQuery(api.outbox.listFailed);
  const failedCount = failed?.length ?? 0;

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="font-heading text-xl font-semibold">Admin</h1>
        <p className="text-sm text-muted-foreground">Lenders, every loan, and notifications that failed to send.</p>
      </div>

      <Tabs defaultValue="users">
        <TabsList>
          <TabsTrigger value="users">Users</TabsTrigger>
          <TabsTrigger value="loans">All loans</TabsTrigger>
          <TabsTrigger value="failed">
            Failed notifications
            {failedCount > 0 && <Badge variant="destructive">{failedCount}</Badge>}
          </TabsTrigger>
        </TabsList>
        <TabsContent value="users" className="pt-3">
          <UsersTab />
        </TabsContent>
        <TabsContent value="loans" className="pt-3">
          <LoanList loans={loans} perspective="admin" empty="No loans yet." />
        </TabsContent>
        <TabsContent value="failed" className="pt-3">
          <FailedTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}
