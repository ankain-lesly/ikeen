import Image from "next/image";

export function PlatformsBento() {
  return (
    <section
      id="platforms"
      className="mx-auto w-full max-w-[1120px] px-6 py-24 sm:px-10 sm:py-28"
    >
      {/* Split section header */}
      <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
        <h2 className="max-w-xl font-heading text-[clamp(2rem,5vw,3.5rem)] font-bold leading-[1.02] tracking-[-0.03em] text-foreground">
          <span className="block">Built for every screen</span>
          <span className="block text-muted-foreground">you think on.</span>
        </h2>
        <p className="max-w-md text-base leading-relaxed text-muted-foreground sm:text-lg">
          Start a note on your phone, refine it in the browser, and review it on
          your desktop—same block model, zero format drift.
        </p>
      </div>

      {/* Asymmetric bento grid */}
      <div className="mt-12 grid grid-cols-1 gap-6 lg:grid-cols-5">
        {/* 1. Web Workspace (3 cols) */}
        <div className="flex flex-col justify-between overflow-hidden rounded-[2rem] border border-border bg-card p-8 lg:col-span-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-primary">
              Web Workspace
            </p>
            <h3 className="mt-2 font-heading text-2xl font-bold tracking-tight text-foreground">
              Instant access in any browser
            </h3>
            <p className="mt-2.5 max-w-lg text-sm leading-relaxed text-muted-foreground">
              Full notes, folders, block editing, and Scratchpad directly at{" "}
              <span className="font-mono text-foreground">/app</span>—backed by
              live server queries with zero setup.
            </p>
          </div>

          <div className="mt-8 overflow-hidden rounded-2xl border border-border/80 bg-background">
            <Image
              src="/images/mockups/web-workspace.jpg"
              alt="iKeen Web Workspace block editor with sidebar folders and synced architecture note"
              width={1280}
              height={720}
              className="w-full h-auto object-cover"
            />
          </div>
        </div>

        {/* 2. Mobile (2 cols) */}
        <div className="flex flex-col justify-between overflow-hidden rounded-[2rem] border border-border bg-secondary/60 p-8 lg:col-span-2">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Android &amp; iOS
            </p>
            <h3 className="mt-2 font-heading text-2xl font-bold tracking-tight text-foreground">
              Local-first in your pocket
            </h3>
            <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">
              Offline-resilient capture, share-sheet ingestion, voice &amp; image
              blocks, and background delta sync when you reconnect.
            </p>
          </div>

          <div className="mt-8 mx-auto w-full max-w-[260px] overflow-hidden rounded-2xl border border-border/80 bg-background">
            <Image
              src="/images/mockups/mobile-notes.jpg"
              alt="iKeen Mobile Notes local-first workspace with Scratchpad and note cards"
              width={900}
              height={1200}
              className="w-full h-auto object-cover"
            />
          </div>
        </div>

        {/* 3. Desktop (3 cols) */}
        <div className="flex flex-col justify-between gap-6 overflow-hidden rounded-[2rem] border border-border bg-card p-8 lg:col-span-3">
          <div className="max-w-lg">
            <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Desktop Client
            </p>
            <h3 className="mt-2 font-heading text-2xl font-bold tracking-tight text-foreground">
              Keyboard-first focus
            </h3>
            <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">
              Lightweight native desktop companion with global Quick Capture HUD,
              markdown preview, and instant switching without leaving your flow.
            </p>
          </div>
          <div className="overflow-hidden rounded-2xl border border-border/80 bg-background">
            <Image
              src="/images/mockups/desktop-workspace.jpg"
              alt="iKeen Desktop Workspace with floating Quick Capture HUD overlay"
              width={1280}
              height={720}
              className="w-full h-auto object-cover"
            />
          </div>
        </div>

        {/* 4. Cross-Device Sync (2 cols) */}
        <div className="flex flex-col justify-between rounded-[2rem] border border-border bg-card p-8 lg:col-span-2">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-primary">
              Unified Model
            </p>
            <h3 className="mt-2 font-heading text-2xl font-bold tracking-tight text-foreground">
              Blocks stay intact
            </h3>
            <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">
              Text, checklists, bullet lists, and media attachments share one
              canonical schema across every platform.
            </p>
          </div>
          <div className="mt-6 flex items-center gap-2 text-xs font-mono text-muted-foreground">
            <span className="rounded-md border border-border bg-background px-2.5 py-1 text-foreground">
              text
            </span>
            <span className="rounded-md border border-border bg-background px-2.5 py-1 text-foreground">
              list
            </span>
            <span className="rounded-md border border-border bg-background px-2.5 py-1 text-foreground">
              media
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
