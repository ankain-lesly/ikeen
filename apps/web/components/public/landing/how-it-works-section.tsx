import {
  Bell,
  Bot,
  Cloud,
  FolderKanban,
  Image as ImageIcon,
  ListChecks,
  PenLine,
  Share2,
} from "lucide-react";
import { Reveal, RevealItem, RevealStagger } from "./reveal";

const ITEMS = [
  {
    step: "01",
    title: "Capture anywhere",
    description:
      "Drop fleeting ideas into Scratchpad, voice/media blocks, or Desktop Quick Capture—even offline.",
    icon: PenLine,
  },
  {
    step: "02",
    title: "Structure & recall with AI",
    description:
      "Ask the AI Agent to summarize notes, set reminders, organize folders, or recall preferences.",
    icon: Bot,
  },
  {
    step: "03",
    title: "Sync local-first",
    description:
      "Local SQLite storage on Mobile and Desktop merges cleanly with the Web Workspace everywhere.",
    icon: Cloud,
  },
  {
    step: "04",
    title: "Share or connect via MCP",
    description:
      "Publish notes to password-optional links or connect Claude Desktop and Cursor via MCP keys.",
    icon: Share2,
  },
  {
    step: "05",
    title: "Structured blocks & checklists",
    description:
      "Compose markdown text blocks, interactive checkboxes, bullets, and ordered lists that reorder cleanly.",
    icon: ListChecks,
  },
  {
    step: "06",
    title: "Folders, pins & archive",
    description:
      "Group projects in color-coded folders, pin active references, and archive finished threads.",
    icon: FolderKanban,
  },
  {
    step: "07",
    title: "Media & voice attachments",
    description:
      "Keep images, audio notes, and reference files right alongside your writing with synced URLs.",
    icon: ImageIcon,
  },
  {
    step: "08",
    title: "Instant search & reminders",
    description:
      "Filter by folder, tags, or keywords in milliseconds and schedule recurring device reminders.",
    icon: Bell,
  },
] as const;

export function HowItWorksSection() {
  return (
    <section
      id="how-it-works"
      className="mx-auto w-full max-w-[1120px] px-6 py-24 sm:px-10 sm:py-28"
    >
      <Reveal className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
        <h2 className="max-w-xl font-heading text-[clamp(2rem,5vw,3.5rem)] font-bold leading-[1.02] tracking-[-0.03em] text-foreground">
          <span className="block">From fleeting spark</span>
          <span className="block text-muted-foreground">to synced memory.</span>
        </h2>
        <p className="max-w-md text-base leading-relaxed text-muted-foreground sm:text-lg">
          A calm set of primitives designed so capturing never interrupts
          thinking, and retrieval never requires hunting.
        </p>
      </Reveal>

      <RevealStagger className="mt-12 grid grid-cols-2 gap-4 sm:gap-5 lg:grid-cols-4">
        {ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <RevealItem
              key={item.step}
              className="flex flex-col justify-between rounded-2xl sm:rounded-3xl border border-border/70 bg-card/70 p-5 sm:p-7 transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/35"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-semibold tracking-wider text-primary">
                    {item.step}
                  </span>
                  <div className="size-8 sm:size-9 rounded-xl border border-border/70 bg-background flex items-center justify-center text-foreground">
                    <Icon className="size-3.5 sm:size-4 text-primary" />
                  </div>
                </div>
                <h3 className="mt-5 font-heading text-base sm:text-lg font-bold tracking-tight text-foreground">
                  {item.title}
                </h3>
                <p className="mt-2 text-xs sm:text-sm leading-relaxed text-muted-foreground">
                  {item.description}
                </p>
              </div>
            </RevealItem>
          );
        })}
      </RevealStagger>
    </section>
  );
}
