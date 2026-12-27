import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Reveal } from "./reveal";

export function ClosingCta() {
  return (
    <section className="mx-auto w-full max-w-[1120px] px-6 pt-4 pb-24 sm:px-10 sm:pb-28">
      <Reveal className="grid grid-cols-1 items-center gap-12 rounded-[2.5rem] border border-border bg-card/70 p-8 sm:p-12 lg:grid-cols-12">
        {/* Left column: Mobile showcase visual */}
        <div className="lg:col-span-6">
          <div className="overflow-hidden rounded-3xl border border-border/80 bg-background shadow-md">
            <Image
              src="/images/mockups/think-clearly-mobile.webp"
              alt="iKeen mobile notes experience showcase"
              width={800}
              height={600}
              className="w-full h-auto object-cover"
            />
          </div>
        </div>

        {/* Right column: Think clearly content & CTAs */}
        <div className="flex flex-col items-start text-left lg:col-span-6">
          <Image
            src="/icon.png"
            alt="iKeen"
            width={56}
            height={56}
            className="size-14 rounded-2xl shadow-md"
          />

          <h2 className="mt-6 font-heading text-[clamp(2.25rem,5.5vw,3.75rem)] font-bold leading-[0.98] tracking-[-0.03em]">
            <span className="block text-foreground">Think clearly.</span>
            <span className="block text-primary">Keep it yours.</span>
          </h2>

          <p className="mt-4 max-w-md text-sm leading-relaxed text-muted-foreground sm:text-base">
            Available on the Web, Android, iOS, and Windows Desktop. Sign in
            once and pick up any note right where you left off.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3.5">
            <Link
              href="/app"
              className="inline-flex items-center gap-2 rounded-full bg-primary px-7 py-3.5 text-sm font-bold text-primary-foreground transition-opacity hover:opacity-90"
            >
              <span>Open Workspace</span>
              <ArrowRight className="size-4" />
            </Link>
            <Link
              href="/download"
              className="inline-flex items-center gap-2 rounded-full border border-border bg-background px-7 py-3.5 text-sm font-semibold text-foreground transition-colors hover:bg-secondary"
            >
              Download App
            </Link>
          </div>
        </div>
      </Reveal>
    </section>
  );
}
