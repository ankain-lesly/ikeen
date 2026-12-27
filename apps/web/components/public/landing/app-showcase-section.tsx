import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { Reveal } from "./reveal";

const AGENT_CAPABILITIES = [
  "Summarize long notes and checklists into crisp action items on demand",
  "Create notes, organize folders, and schedule recurring reminders from natural chat",
  "Retain personal preferences and context across conversations with persistent memory",
  "Execute connected external tools and web research directly inside your thread",
] as const;

export function AppShowcaseSection() {
  return (
    <section
      id="agent-showcase"
      className="mx-auto w-full max-w-[1120px] px-6 pb-24 sm:px-10 sm:pb-28"
    >
      <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
        {/* Left column: AI Agent-only narrative & capabilities */}
        <Reveal className="space-y-6 lg:col-span-6">
          <h2 className="font-heading text-[clamp(2rem,4.8vw,3.35rem)] font-bold leading-[1.03] tracking-[-0.03em] text-foreground">
            <span>An AI Agent that acts </span>
            <span className="text-muted-foreground">on your workspace.</span>
          </h2>
          <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
            More than chat—iKeen&apos;s built-in agent reads your notes, runs
            structured tool calls, sets reminders, and remembers how you work.
          </p>

          <ul className="space-y-3 pt-1">
            {AGENT_CAPABILITIES.map((item) => (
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
              <span>Try iKeen Agent</span>
              <ArrowRight className="size-4" />
            </Link>
            <Link
              href="/mcp"
              className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-6 py-3 text-sm font-semibold text-foreground transition-colors hover:bg-secondary"
            >
              Explore MCP Tools
            </Link>
          </div>
        </Reveal>

        {/* Right column: Single realistic studio smartphone mockup */}
        <Reveal delay={0.08} className="lg:col-span-6">
          <div className="overflow-hidden rounded-[2rem] border border-border bg-card shadow-lg">
            <Image
              src="/images/mockups/agent-realistic.jpg"
              alt="Realistic studio smartphone mockup showing iKeen AI Agent summarizing a checklist and setting a reminder"
              width={1200}
              height={900}
              className="w-full h-auto object-cover"
            />
          </div>
        </Reveal>
      </div>
    </section>
  );
}
