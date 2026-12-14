import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

import { ALL_FAQ_ITEMS, FAQ_CATEGORIES } from "@/lib/content/faq";
import { FaqBrowser } from "@/components/public/faq-browser";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "FAQ",
  description:
    "Answers to common questions about iKeen sync, offline support, Scratchpad, AI Agent, MCP server, privacy, and pricing.",
  alternates: {
    canonical: "/faq",
  },
  openGraph: {
    title: "Frequently Asked Questions · iKeen",
    description:
      "Everything you need to know about iKeen's local-first notes, sync, AI Agent, MCP integration, and plans.",
    url: "/faq",
  },
};

const FAQ_JSON_LD = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: ALL_FAQ_ITEMS.map((item) => ({
    "@type": "Question",
    name: item.question,
    acceptedAnswer: {
      "@type": "Answer",
      text: item.answer,
    },
  })),
};

export default function FaqPage() {
  return (
    <main className="flex-1">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(FAQ_JSON_LD) }}
      />

      <section className="mx-auto w-full max-w-[1120px] px-6 py-16 sm:px-10 sm:py-24">
        <div className="max-w-2xl space-y-4">
          <h1 className="font-heading text-[clamp(2.25rem,5vw,3.75rem)] font-bold leading-[1.02] tracking-[-0.03em] text-foreground">
            <span>Frequently asked </span>
            <span className="text-muted-foreground">questions.</span>
          </h1>
          <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
            Quick answers on how iKeen handles local-first sync, Scratchpad,
            AI &amp; MCP integrations, privacy, and upcoming plans.
          </p>
        </div>

        <FaqBrowser categories={FAQ_CATEGORIES} />

        <div className="mt-20 rounded-2xl border border-border bg-card/70 p-8 sm:p-10 flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1.5 max-w-xl">
            <h2 className="font-heading text-xl font-bold text-foreground">
              Ready to try iKeen?
            </h2>
            <p className="text-sm text-muted-foreground">
              Open the Web Workspace instantly or download the local-first
              Mobile and Desktop apps.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button
              render={
                <Link href="/app" className="gap-2 font-semibold">
                  <span>Open Workspace</span>
                  <ArrowRight className="size-4" />
                </Link>
              }
            />
            <Button
              variant="outline"
              render={
                <Link href="/download" className="font-semibold">
                  Download App
                </Link>
              }
            />
          </div>
        </div>
      </section>
    </main>
  );
}
