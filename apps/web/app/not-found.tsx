import Link from "next/link";
import { ArrowLeft, Compass, Home } from "lucide-react";

import { PublicHeader } from "@/components/public/public-header";
import { PublicFooter } from "@/components/public/public-footer";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <PublicHeader />
      <main className="flex-1 flex items-center justify-center px-6 py-24">
        <div className="max-w-md w-full text-center space-y-6">
          <p className="font-mono text-xs uppercase tracking-[0.16em] text-primary">
            404 · Not Found
          </p>
          <h1 className="font-heading text-3xl sm:text-4xl font-bold tracking-tight text-foreground">
            This page doesn&apos;t exist.
          </h1>
          <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
            The link may be broken, expired, or moved. Head back home or jump
            straight into your workspace.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <Button
              render={
                <Link href="/" className="gap-2">
                  <Home className="size-4" />
                  <span>Back to Home</span>
                </Link>
              }
            />
            <Button
              variant="outline"
              render={
                <Link href="/app" className="gap-2">
                  <Compass className="size-4" />
                  <span>Open Workspace</span>
                </Link>
              }
            />
            <Button
              variant="ghost"
              render={
                <Link href="/faq" className="gap-1.5 text-muted-foreground">
                  <ArrowLeft className="size-3.5" />
                  <span>Read FAQ</span>
                </Link>
              }
            />
          </div>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
