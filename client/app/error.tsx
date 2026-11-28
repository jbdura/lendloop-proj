"use client";

import { Button } from "@/components/ui/button";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="flex flex-col items-center gap-3 py-16 text-center text-sm">
      <p className="font-medium">Something went wrong.</p>
      <p className="text-muted-foreground">Reload the page, or try again.</p>
      <Button onClick={reset}>Try again</Button>
    </div>
  );
}
