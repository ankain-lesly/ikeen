import { BookOpen, Code2, Layers, Quote } from "lucide-react";

const USE_CASES = [
  {
    role: "Solo Engineers",
    title: "Specs, snippets & MCP context",
    description:
      "Draft architecture notes in markdown blocks, keep daily tasks in Scratchpad, and expose your workspace to Claude Desktop or Cursor via scoped MCP keys.",
    metric: "Zero context switching",
    icon: Code2,
  },
  {
    role: "Researchers & Students",
    title: "Offline capture to clean synthesis",
    description:
      "Jot reading takeaways offline on mobile, attach reference media, and ask the AI Agent to condense long notes into review checklists.",
    metric: "100% offline-resilient",
    icon: BookOpen,
  },
  {
    role: "Builders & Writers",
    title: "Draft private, publish one link",
    description:
      "Iterate on rough outlines across Desktop and Web, then share a single clean read-only or forkable link (/s/[slug]) when it is ready.",
    metric: "One-click public share",
    icon: Layers,
  },
] as const;

export function SocialProofSection() {
  return (
    <section
      id="use-cases"
      className="mx-auto w-full max-w-[1120px] px-6 pb-24 sm:px-10 sm:pb-28"
    >
      <div className="max-w-2xl space-y-3">
        <p className="font-mono text-xs uppercase tracking-[0.14em] text-primary">
          Built For Real Workflows
        </p>
        <h2 className="font-heading text-[clamp(2rem,5vw,3.5rem)] font-bold leading-[1.02] tracking-[-0.03em] text-foreground">
          <span>Calm enough for daily notes. </span>
          <span className="text-muted-foreground">Sharp enough for deep work.</span>
        </h2>
      </div>

      {/* Top row: 3 concise workflow-outcome cards */}
      <div className="mt-12 grid grid-cols-1 gap-5 md:grid-cols-3">
        {USE_CASES.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.role}
              className="flex flex-col justify-between rounded-3xl border border-border bg-card/70 p-7"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs uppercase tracking-wider text-muted-foreground">
                    {item.role}
                  </span>
                  <Icon className="size-4 text-primary" />
                </div>
                <h3 className="mt-4 font-heading text-lg font-bold tracking-tight text-foreground">
                  {item.title}
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">
                  {item.description}
                </p>
              </div>
              <div className="mt-6 border-t border-border/60 pt-4 font-mono text-xs text-primary">
                {item.metric}
              </div>
            </div>
          );
        })}
      </div>

      {/* Bottom row: 1 featured quote callout */}
      <figure className="mt-6 rounded-3xl border border-primary/25 bg-card p-8 sm:p-10">
        <Quote className="size-6 text-primary/80" />
        <blockquote className="mt-4 max-w-3xl font-heading text-xl font-semibold leading-snug tracking-tight text-foreground sm:text-2xl">
          &ldquo;I stopped juggling three note apps once Scratchpad, local-first
          mobile capture, and MCP access lived in the same workspace. Everything
          I write on my phone is waiting on my desktop and readable by my coding
          agent.&rdquo;
        </blockquote>
        <figcaption className="mt-5 flex items-center gap-3 text-sm">
          <div className="size-9 rounded-full border border-primary/30 bg-primary/10 flex items-center justify-center font-heading text-xs font-bold text-primary">
            AM
          </div>
          <div>
            <div className="font-semibold text-foreground">Alex M.</div>
            <div className="text-xs text-muted-foreground">
              Systems Researcher &amp; Early iKeen User
            </div>
          </div>
        </figcaption>
      </figure>
    </section>
  );
}
