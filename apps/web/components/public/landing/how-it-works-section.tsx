import { Bot, Cloud, PenLine, Share2 } from "lucide-react";

const STEPS = [
  {
    step: "01",
    title: "Capture anywhere",
    description:
      "Drop fleeting ideas into Scratchpad, voice/media blocks, or Desktop Quick Capture—even with zero network connection.",
    icon: PenLine,
  },
  {
    step: "02",
    title: "Structure & recall with AI",
    description:
      "Ask the Mobile AI Agent to summarize notes, set reminders, organize folders, or remember preferences across sessions.",
    icon: Bot,
  },
  {
    step: "03",
    title: "Sync local-first",
    description:
      "Local SQLite storage on Mobile and Desktop merges cleanly with the Web Workspace so every screen stays current.",
    icon: Cloud,
  },
  {
    step: "04",
    title: "Share or connect via MCP",
    description:
      "Publish individual notes to password-optional links (/s/[slug]) or connect Claude Desktop and Cursor via scoped MCP keys.",
    icon: Share2,
  },
] as const;

export function HowItWorksSection() {
  return (
    <section
      id="how-it-works"
      className="mx-auto w-full max-w-[1120px] px-6 pb-24 sm:px-10 sm:pb-28"
    >
      <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
        <div className="space-y-3">
          <p className="font-mono text-xs uppercase tracking-[0.14em] text-primary">
            How It Works
          </p>
          <h2 className="max-w-xl font-heading text-[clamp(2rem,5vw,3.5rem)] font-bold leading-[1.02] tracking-[-0.03em] text-foreground">
            <span className="block">From fleeting spark</span>
            <span className="block text-muted-foreground">to synced memory.</span>
          </h2>
        </div>
        <p className="max-w-md text-base leading-relaxed text-muted-foreground sm:text-lg">
          Four deliberate steps designed so capturing never interrupts thinking,
          and retrieval never requires hunting.
        </p>
      </div>

      <div className="mt-12 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {STEPS.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.step}
              className="flex flex-col justify-between rounded-3xl border border-border/70 bg-card/70 p-7"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-semibold tracking-wider text-primary">
                    {item.step}
                  </span>
                  <div className="size-9 rounded-xl border border-border/70 bg-background flex items-center justify-center text-foreground">
                    <Icon className="size-4 text-primary" />
                  </div>
                </div>
                <h3 className="mt-6 font-heading text-lg font-bold tracking-tight text-foreground">
                  {item.title}
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">
                  {item.description}
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
