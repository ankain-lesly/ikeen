import Image from "next/image";
import { Blocks, Globe, Keyboard, Smartphone } from "lucide-react";
import { Reveal } from "./reveal";

const FLOATING_FEATURES = [
  {
    title: "Web Workspace",
    detail: "Instant browser editing at /app with live queries.",
    icon: Globe,
    positionClass: "lg:top-6 lg:right-6",
  },
  {
    title: "Android & iOS",
    detail: "Local-first SQLite with offline capture & delta sync.",
    icon: Smartphone,
    positionClass: "lg:top-1/2 lg:-translate-y-1/2 lg:left-6",
  },
  {
    title: "Desktop Client",
    detail: "Keyboard-first native companion with Quick Capture HUD.",
    icon: Keyboard,
    positionClass: "lg:bottom-24 lg:right-6",
  },
  {
    title: "Unified Blocks",
    detail: "Canonical text, list, and media schema across every screen.",
    icon: Blocks,
    positionClass: "lg:bottom-6 lg:left-1/2 lg:-translate-x-1/2",
  },
] as const;

export function PlatformsBento() {
  return (
    <section
      id="platforms"
      className="mx-auto w-full max-w-[1120px] px-6 pb-24 sm:px-10 sm:pb-28"
    >
      {/* Split section header */}
      <Reveal className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
        <h2 className="max-w-xl font-heading text-[clamp(2rem,5vw,3.5rem)] font-bold leading-[1.02] tracking-[-0.03em] text-foreground">
          <span className="block">Built for every screen</span>
          <span className="block text-muted-foreground">you think on.</span>
        </h2>
        <p className="max-w-md text-base leading-relaxed text-muted-foreground sm:text-lg">
          Start a note on your phone, refine it in the browser, and review it on
          your desktop—same block model, zero format drift.
        </p>
      </Reveal>

      {/* Single large realistic Mac + Android composite mockup with 4 floating feature cards */}
      <Reveal delay={0.08} className="mt-12 relative">
        <div className="relative overflow-hidden rounded-[2rem] border border-border bg-card shadow-lg">
          <Image
            src="/images/mockups/devices-composite.jpg"
            alt="Realistic MacBook and Android smartphone displaying iKeen light-theme workspace"
            width={1600}
            height={900}
            className="w-full h-auto object-cover"
            priority={false}
          />

          {/* Desktop floating feature badges positioned cleanly around the hardware */}
          <div className="hidden lg:block">
            {FLOATING_FEATURES.map((feature) => {
              const Icon = feature.icon;
              return (
                <div
                  key={feature.title}
                  className={`absolute ${feature.positionClass} max-w-[240px] rounded-2xl border border-border/80 bg-background/90 backdrop-blur-md p-4 shadow-xl transition-colors hover:border-primary/45`}
                >
                  <div className="flex items-center gap-2.5">
                    <div className="size-8 shrink-0 rounded-lg bg-primary/15 border border-primary/25 flex items-center justify-center text-primary">
                      <Icon className="size-4" />
                    </div>
                    <h3 className="font-heading text-sm font-bold text-foreground">
                      {feature.title}
                    </h3>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                    {feature.detail}
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        {/* Mobile / tablet compact 2x2 grid below mockup so cards never obscure the devices */}
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:hidden">
          {FLOATING_FEATURES.map((feature) => {
            const Icon = feature.icon;
            return (
              <div
                key={feature.title}
                className="rounded-2xl border border-border bg-card p-4"
              >
                <div className="flex items-center gap-2.5">
                  <div className="size-8 shrink-0 rounded-lg bg-primary/15 border border-primary/25 flex items-center justify-center text-primary">
                    <Icon className="size-4" />
                  </div>
                  <h3 className="font-heading text-sm font-bold text-foreground">
                    {feature.title}
                  </h3>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                  {feature.detail}
                </p>
              </div>
            );
          })}
        </div>
      </Reveal>
    </section>
  );
}
