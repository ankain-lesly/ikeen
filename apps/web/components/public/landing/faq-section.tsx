import Link from "next/link";
import { ArrowRight } from "lucide-react";

import { FEATURED_FAQ_ITEMS } from "@/lib/content/faq";
import { Reveal } from "./reveal";

export function FaqSection() {
  return (
    <section
      id="faq"
      className="mx-auto w-full max-w-[1120px] px-6 pb-24 sm:px-10 sm:pb-28"
    >
      <Reveal className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <h2 className="font-heading text-[clamp(2rem,5vw,3.5rem)] font-bold leading-[1.02] tracking-[-0.03em] text-foreground">
          <span>Questions, </span>
          <span className="text-muted-foreground">answered.</span>
        </h2>

        <Link
          href="/faq"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
        >
          <span>Browse all questions</span>
          <ArrowRight className="size-4" />
        </Link>
      </Reveal>

      <Reveal delay={0.06} className="mt-10 divide-y divide-border border-y border-border">
        {FEATURED_FAQ_ITEMS.map((item, idx) => (
          <details
            key={item.question}
            open={idx === 0}
            className="group py-6"
          >
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-heading text-base font-bold text-foreground sm:text-lg [&::-webkit-details-marker]:hidden">
              <span>{item.question}</span>
              <span
                aria-hidden="true"
                className="shrink-0 font-mono text-2xl font-normal leading-none text-primary transition-transform duration-200 group-open:rotate-45"
              >
                +
              </span>
            </summary>
            <p className="mt-3.5 max-w-3xl text-sm leading-relaxed text-muted-foreground sm:text-base">
              {item.answer}
            </p>
          </details>
        ))}
      </Reveal>
    </section>
  );
}
