"use client";

import * as React from "react";
import { ChevronLeft, ChevronRight, Quote } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { Reveal } from "./reveal";

interface Testimonial {
  feature: string;
  quote: string;
  author: string;
  initials: string;
  role: string;
}

const TESTIMONIALS: readonly Testimonial[] = [
  {
    feature: "Scratchpad & MCP Server",
    quote:
      "I stopped juggling three note apps once Scratchpad, local-first mobile capture, and MCP access lived in the same workspace. Everything I write on my phone is waiting on my desktop and readable by my coding agent.",
    author: "Alex M.",
    initials: "AM",
    role: "Systems Researcher",
  },
  {
    feature: "Mobile AI Agent & Reminders",
    quote:
      "After long meetings I dump raw bullet points into a note and ask the iKeen Agent to summarize action items and schedule follow-up reminders. It turns messy thoughts into a clear plan in seconds.",
    author: "Nadia K.",
    initials: "NK",
    role: "Product Engineer",
  },
  {
    feature: "Desktop Quick Capture & Public Sharing",
    quote:
      "The global Quick Capture shortcut lets me save specs without leaving my editor, and publishing a clean read-only link for teammates takes one click—no heavy workspace permissions or formatting drift.",
    author: "Daniel T.",
    initials: "DT",
    role: "Independent Builder",
  },
];

export function SocialProofSection() {
  const [activeIndex, setActiveIndex] = React.useState(0);
  const current = TESTIMONIALS[activeIndex];

  function handlePrev() {
    setActiveIndex((prev) => (prev === 0 ? TESTIMONIALS.length - 1 : prev - 1));
  }

  function handleNext() {
    setActiveIndex((prev) => (prev === TESTIMONIALS.length - 1 ? 0 : prev + 1));
  }

  return (
    <section
      id="stories"
      className="mx-auto w-full max-w-[1120px] px-6 pb-24 sm:px-10 sm:pb-28"
    >
      <Reveal className="flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
        <h2 className="max-w-xl font-heading text-[clamp(2rem,5vw,3.5rem)] font-bold leading-[1.02] tracking-[-0.03em] text-foreground">
          <span className="block">How people think</span>
          <span className="block text-muted-foreground">with iKeen.</span>
        </h2>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handlePrev}
            aria-label="Previous testimonial"
            className="inline-flex size-10 items-center justify-center rounded-full border border-border bg-card text-foreground transition-colors hover:border-primary/50 hover:text-primary cursor-pointer"
          >
            <ChevronLeft className="size-4" />
          </button>
          <button
            type="button"
            onClick={handleNext}
            aria-label="Next testimonial"
            className="inline-flex size-10 items-center justify-center rounded-full border border-border bg-card text-foreground transition-colors hover:border-primary/50 hover:text-primary cursor-pointer"
          >
            <ChevronRight className="size-4" />
          </button>
        </div>
      </Reveal>

      <Reveal delay={0.08}>
        <figure className="mt-10 rounded-3xl border border-primary/25 bg-card p-8 sm:p-12">
          <AnimatePresence mode="wait">
            <motion.div
              key={current.author}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            >
              <div className="flex flex-wrap items-center justify-between gap-4">
                <p className="font-mono text-xs font-semibold text-primary">
                  Feature used · {current.feature}
                </p>
                <Quote className="size-5 text-primary/70" />
              </div>

              <blockquote className="mt-6 max-w-4xl font-heading text-xl font-semibold leading-snug tracking-tight text-foreground sm:text-2xl lg:text-[1.7rem]">
                &ldquo;{current.quote}&rdquo;
              </blockquote>
            </motion.div>
          </AnimatePresence>

          <div className="mt-8 flex flex-wrap items-center justify-between gap-6 border-t border-border/60 pt-6">
            <figcaption className="flex items-center gap-3 text-sm">
              <div className="size-10 rounded-full border border-primary/30 bg-primary/10 flex items-center justify-center font-heading text-xs font-bold text-primary">
                {current.initials}
              </div>
              <div>
                <div className="font-semibold text-foreground">{current.author}</div>
                <div className="text-xs text-muted-foreground">{current.role}</div>
              </div>
            </figcaption>

            <div
              className="flex items-center gap-2"
              role="tablist"
              aria-label="Testimonials"
            >
              {TESTIMONIALS.map((item, idx) => (
                <button
                  key={item.author}
                  type="button"
                  role="tab"
                  aria-selected={idx === activeIndex}
                  aria-label={`Show testimonial from ${item.author}`}
                  onClick={() => setActiveIndex(idx)}
                  className={`h-2 rounded-full transition-all cursor-pointer ${
                    idx === activeIndex
                      ? "w-7 bg-primary"
                      : "w-2 bg-border hover:bg-muted-foreground/60"
                  }`}
                />
              ))}
            </div>
          </div>
        </figure>
      </Reveal>
    </section>
  );
}
