"use client";

import * as React from "react";
import Link from "next/link";
import { AlertTriangle, Home, RefreshCw } from "lucide-react";

import { Button } from "@/components/ui/button";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  React.useEffect(() => {
    console.error("iKeen web error boundary:", error);
  }, [error]);

  return (
    <main className="min-h-screen flex items-center justify-center px-6 py-24 bg-background text-foreground">
      <div className="max-w-md w-full rounded-2xl border border-border bg-card p-8 text-center space-y-5">
        <div className="mx-auto size-12 rounded-xl bg-destructive/10 border border-destructive/20 flex items-center justify-center text-destructive">
          <AlertTriangle className="size-5" />
        </div>
        <div className="space-y-2">
          <h1 className="font-heading text-xl font-bold tracking-tight text-foreground">
            Something went wrong
          </h1>
          <p className="text-sm text-muted-foreground leading-relaxed">
            An unexpected error interrupted this view. You can retry right away
            or return to the home page.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
          <Button onClick={reset} className="gap-2">
            <RefreshCw className="size-4" />
            <span>Try Again</span>
          </Button>
          <Button
            variant="outline"
            render={
              <Link href="/" className="gap-2">
                <Home className="size-4" />
                <span>Back to Home</span>
              </Link>
            }
          />
        </div>
      </div>
    </main>
  );
}
