import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Check, Smartphone, Sparkles } from "lucide-react";

const HIGHLIGHTS = [
  "Local-first SQLite notes with instant offline capture & delta sync",
  "Streaming Mobile AI Agent with real tool calls for notes, folders, and reminders",
  "Dedicated Scratchpad pinned at the top of every device",
  "Native Windows Desktop app with global Quick Capture HUD",
] as const;

export function AppShowcaseSection() {
  return (
    <section
      id="showcase"
      className="mx-auto w-full max-w-[1120px] px-6 pb-24 sm:px-10 sm:pb-28"
    >
      <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
        {/* Left column: Copy + highlights + CTAs */}
        <div className="space-y-6 lg:col-span-5">
          <p className="font-mono text-xs uppercase tracking-[0.14em] text-primary">
            Mobile & AI Agent
          </p>
          <h2 className="font-heading text-[clamp(2rem,4.5vw,3.25rem)] font-bold leading-[1.04] tracking-[-0.03em] text-foreground">
            <span>Your notes and AI Agent, </span>
            <span className="text-muted-foreground">in one pocket workspace.</span>
          </h2>
          <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
            Capture thoughts offline, summarize long checklists in seconds, and
            schedule reminders directly from natural conversation—all synced back
            to your Web and Desktop workspaces.
          </p>

          <ul className="space-y-3 pt-1">
            {HIGHLIGHTS.map((item) => (
              <li
                key={item}
                className="flex items-start gap-2.5 text-sm text-foreground/90"
              >
                <Check className="mt-0.5 size-4 shrink-0 text-primary" />
                <span>{item}</span>
              </li>
            ))}
          </ul>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Link
              href="/download#mobile"
              className="inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-bold text-primary-foreground transition-opacity hover:opacity-90"
            >
              <Smartphone className="size-4" />
              <span>Get Mobile App</span>
              <ArrowRight className="size-4" />
            </Link>
            <Link
              href="/download#desktop"
              className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-6 py-3 text-sm font-semibold text-foreground transition-colors hover:bg-secondary"
            >
              <span>Desktop App</span>
            </Link>
          </div>
        </div>

        {/* Right column: Side-by-side Mobile Notes & Mobile AI Agent visuals */}
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:col-span-7">
          <div className="overflow-hidden rounded-3xl border border-border bg-card p-3">
            <div className="flex items-center justify-between px-2 pb-2.5 pt-1 text-xs">
              <span className="font-heading font-semibold text-foreground">
                Local-First Notes
              </span>
              <span className="font-mono text-[11px] text-muted-foreground">
                Android · iOS
              </span>
            </div>
            <div className="overflow-hidden rounded-2xl border border-border/60 bg-background">
              <Image
                src="/images/mockups/mobile-notes.jpg"
                alt="iKeen Mobile Notes interface showing pinned Scratchpad and local-first note cards"
                width={900}
                height={1200}
                className="w-full h-auto object-cover"
              />
            </div>
          </div>

          <div className="overflow-hidden rounded-3xl border border-primary/35 bg-card p-3 shadow-[0_0_40px_rgba(57,255,20,0.06)]">
            <div className="flex items-center justify-between px-2 pb-2.5 pt-1 text-xs">
              <span className="inline-flex items-center gap-1.5 font-heading font-semibold text-foreground">
                <Sparkles className="size-3.5 text-primary" />
                iKeen AI Agent
              </span>
              <span className="font-mono text-[11px] text-primary">
                Tool Calls
              </span>
            </div>
            <div className="overflow-hidden rounded-2xl border border-border/60 bg-background">
              <Image
                src="/images/mockups/mobile-agent.jpg"
                alt="iKeen Mobile AI Agent summarizing a checklist and scheduling a reminder with tool cards"
                width={900}
                height={1200}
                className="w-full h-auto object-cover"
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
