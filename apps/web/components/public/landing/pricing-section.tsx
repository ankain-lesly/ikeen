"use client";

import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";

import {
  PLAN_INTENT_LABELS,
  useAuthUiStore,
  type AuthPlanIntent,
} from "@/lib/stores/auth-ui-store";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Reveal, RevealItem, RevealStagger } from "./reveal";

interface PricingTier {
  name: string;
  planId?: AuthPlanIntent;
  price: string;
  cadence: string;
  description: string;
  status: "available" | "coming-soon";
  highlighted?: boolean;
  ctaLabel: string;
  ctaHref?: string;
  features: readonly string[];
}

const PRICING_TIERS: readonly PricingTier[] = [
  {
    name: "Free",
    price: "$0",
    cadence: "forever",
    description:
      "Everything you need for local-first personal note-taking across all your devices.",
    status: "available",
    ctaLabel: "Open Workspace",
    ctaHref: "/app",
    features: [
      "Unlimited notes, folders, and structured blocks",
      "Cross-device Scratchpad & reminders",
      "Local-first Mobile & Desktop sync + Web Workspace",
      "Public note sharing with optional password protection",
      "Standard MCP server access with personal API keys",
    ],
  },
  {
    name: "BYOK",
    planId: "byok",
    price: "$4.99",
    cadence: "/ month",
    description:
      "Bring your own OpenAI, Anthropic, or OpenRouter API keys with zero token markups.",
    status: "coming-soon",
    ctaLabel: "Join Early Access",
    features: [
      "Everything in Free",
      "Connect your own LLM provider keys securely",
      "Full AI Agent, tool calling, and MCP workflows",
      "Expanded cloud media storage & priority sync",
      "Direct provider billing with full cost control",
    ],
  },
  {
    name: "Pro",
    planId: "pro",
    price: "$14.99",
    cadence: "/ month",
    description:
      "Managed AI intelligence, persistent memory, and proactive personal workflows built in.",
    status: "coming-soon",
    highlighted: true,
    ctaLabel: "Join Early Access",
    features: [
      "Everything in Free",
      "Managed AI Agent & cross-conversation memory",
      "Automated note summaries & structured insights",
      "Expanded media storage & version history",
      "Priority realtime sync & early feature access",
    ],
  },
];

export function PricingSection() {
  const openAuth = useAuthUiStore((s) => s.openAuth);

  function handleEarlyAccess(planId?: AuthPlanIntent) {
    if (planId) {
      if (typeof window !== "undefined") {
        const url = new URL(window.location.href);
        url.searchParams.set("plan", planId);
        window.history.replaceState({}, "", url.toString());
      }
      openAuth("register", {
        plan: planId,
        label: PLAN_INTENT_LABELS[planId],
      });
      return;
    }
    openAuth("register");
  }

  return (
    <section
      id="pricing"
      className="mb-24 w-full border-y border-border bg-card py-24 sm:mb-28 sm:py-28"
    >
      <div className="mx-auto w-full max-w-[1120px] px-6 sm:px-10">
        <Reveal className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <h2 className="max-w-xl font-heading text-[clamp(2rem,5vw,3.5rem)] font-bold leading-[1.02] tracking-[-0.03em] text-foreground">
            <span className="block">Start free.</span>
            <span className="block text-muted-foreground">
              Scale when you need AI.
            </span>
          </h2>
          <p className="max-w-md text-base leading-relaxed text-muted-foreground sm:text-lg">
            Core notes, Scratchpad, and multi-device sync are free today.
            Managed Pro and Bring-Your-Own-Key plans are rolling out next.
          </p>
        </Reveal>

        <RevealStagger className="mt-12 grid gap-6 md:grid-cols-3">
          {PRICING_TIERS.map((tier) => (
            <RevealItem
              key={tier.name}
              className={`flex flex-col rounded-3xl border p-6 sm:p-7 transition-all duration-200 hover:-translate-y-0.5 ${
                tier.highlighted
                  ? "border-primary/50 bg-background shadow-sm hover:border-primary/70 hover:shadow-[0_0_40px_rgba(57,255,20,0.08)]"
                  : "border-border bg-background/70 hover:border-primary/35"
              }`}
            >
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-heading text-lg font-bold text-foreground">
                {tier.name}
              </h3>
              {tier.status === "available" ? (
                <Badge variant="secondary" className="text-[11px] font-medium">
                  Available Now
                </Badge>
              ) : (
                <Badge variant="outline" className="text-[11px] font-medium">
                  Coming Soon
                </Badge>
              )}
            </div>

            <div className="mt-4 flex items-baseline gap-1.5">
              <span className="font-heading text-4xl font-bold tracking-tight text-foreground">
                {tier.price}
              </span>
              <span className="text-xs font-medium text-muted-foreground">
                {tier.cadence}
              </span>
            </div>

            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
              {tier.description}
            </p>

            <ul className="mt-6 flex-1 space-y-2.5 border-t border-border/60 pt-6">
              {tier.features.map((feature) => (
                <li
                  key={feature}
                  className="flex items-start gap-2.5 text-sm text-foreground/90"
                >
                  <Check className="mt-0.5 size-4 shrink-0 text-primary" />
                  <span>{feature}</span>
                </li>
              ))}
            </ul>

            <div className="mt-8">
              {tier.ctaHref ? (
                <Button
                  className="w-full gap-2 font-semibold"
                  render={
                    <Link href={tier.ctaHref}>
                      <span>{tier.ctaLabel}</span>
                      <ArrowRight className="size-4" />
                    </Link>
                  }
                />
              ) : (
                <Button
                  type="button"
                  variant={tier.highlighted ? "default" : "outline"}
                  onClick={() => handleEarlyAccess(tier.planId)}
                  className="w-full gap-2 font-semibold"
                >
                  <span>{tier.ctaLabel}</span>
                  <ArrowRight className="size-4" />
                </Button>
              )}
            </div>
          </RevealItem>
        ))}
        </RevealStagger>
      </div>
    </section>
  );
}
