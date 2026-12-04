"use client";

import * as React from "react";
import Link from "next/link";
import { motion } from "motion/react";
import {
  Download,
  Monitor,
  Smartphone,
  Apple,
  Globe,
  ShieldCheck,
  FolderLock,
  Sparkles,
  ArrowRight,
  ArrowUpRight,
} from "lucide-react";

const DESKTOP_RELEASE_URL =
  "https://github.com/ankain-lesly/ikeen/releases/latest";
const PLAY_STORE_URL =
  "https://play.google.com/store/apps/details?id=com.techforgelee.ikeen";

const cardMotion = (delay: number) => ({
  initial: { opacity: 0, y: 14 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.35, delay, ease: [0.22, 1, 0.36, 1] as const },
});

export function DownloadView() {
  return (
    <div className="mx-auto w-full max-w-[1040px] flex-1 px-6 sm:px-10 py-14 sm:py-20 space-y-16">
      {/* Hero */}
      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
        className="text-center space-y-3 max-w-xl mx-auto"
      >
        <h1 className="font-heading text-4xl sm:text-5xl font-bold tracking-[-0.03em] text-foreground">
          <span>Get iKeen </span>
          <span className="text-muted-foreground">on your devices.</span>
        </h1>
        <p className="text-base text-muted-foreground leading-relaxed">
          Write everything. Keep it yours. Notes, folders, and Scratchpad across
          every screen.
        </p>
      </motion.section>

      {/* Platform Download Cards */}
      <section aria-labelledby="platforms-heading">
        <h2 id="platforms-heading" className="sr-only">
          Available Platforms
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* 1. Android */}
          <motion.div
            id="mobile"
            {...cardMotion(0.04)}
            className="group relative flex flex-col justify-between gap-6 overflow-hidden rounded-3xl border border-border bg-card/70 p-7 transition-all duration-200 hover:border-primary/50 hover:bg-card"
          >
            <div className="space-y-4">
              <div className="size-12 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary">
                <Smartphone className="size-5" />
              </div>
              <div className="space-y-1.5">
                <h3 className="font-heading text-xl font-bold text-foreground">
                  Android
                </h3>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Local-first notes with offline storage and biometric folder
                  locks.
                </p>
              </div>
            </div>

            <a
              href={PLAY_STORE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition-all hover:bg-primary/90 hover:shadow-[0_0_20px_rgba(57,255,20,0.18)]"
            >
              <Download className="size-4" />
              <span>Google Play Store</span>
              <ArrowUpRight className="size-4 opacity-80" />
            </a>
          </motion.div>

          {/* 2. iPhone & iPad */}
          <motion.div
            {...cardMotion(0.08)}
            className="group relative flex flex-col justify-between gap-6 overflow-hidden rounded-3xl border border-border bg-card/50 p-7 transition-all duration-200 hover:border-border/90"
          >
            <div className="space-y-4">
              <div className="size-12 rounded-2xl bg-secondary border border-border flex items-center justify-center text-foreground">
                <Apple className="size-5" />
              </div>
              <div className="space-y-1.5">
                <h3 className="font-heading text-xl font-bold text-foreground">
                  iPhone &amp; iPad
                </h3>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Native iOS experience with Face ID folder security.
                </p>
              </div>
            </div>

            <span
              aria-disabled="true"
              className="w-full inline-flex h-11 items-center justify-center rounded-xl border border-border bg-secondary/50 px-4 text-sm font-medium text-muted-foreground cursor-not-allowed"
            >
              App Store · Coming Soon
            </span>
          </motion.div>

          {/* 3. Web Browser */}
          <motion.div
            {...cardMotion(0.12)}
            className="group relative flex flex-col justify-between gap-6 overflow-hidden rounded-3xl border border-border bg-card/70 p-7 transition-all duration-200 hover:border-primary/50 hover:bg-card"
          >
            <div className="space-y-4">
              <div className="size-12 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary">
                <Globe className="size-5" />
              </div>
              <div className="space-y-1.5">
                <h3 className="font-heading text-xl font-bold text-foreground">
                  Web Browser
                </h3>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Open your workspace directly in any browser with zero setup.
                </p>
              </div>
            </div>

            <Link
              href="/app"
              className="w-full inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-border bg-background px-4 text-sm font-semibold text-foreground transition-colors hover:border-primary/50 hover:bg-secondary"
            >
              <span>Open in Browser</span>
              <ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-0.5" />
            </Link>
          </motion.div>

          {/* 4. Desktop (Last Option) */}
          <motion.div
            id="desktop"
            {...cardMotion(0.16)}
            className="group relative flex flex-col justify-between gap-6 overflow-hidden rounded-3xl border border-border bg-card/70 p-7 transition-all duration-200 hover:border-primary/50 hover:bg-card"
          >
            <div className="space-y-4">
              <div className="size-12 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary">
                <Monitor className="size-5" />
              </div>
              <div className="space-y-1.5">
                <h3 className="font-heading text-xl font-bold text-foreground">
                  Desktop
                </h3>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Windows x64 (.exe &amp; .msi). macOS &amp; Linux coming soon.
                </p>
              </div>
            </div>

            <a
              href={DESKTOP_RELEASE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-foreground px-4 text-sm font-semibold text-background transition-colors hover:bg-foreground/90"
            >
              <Download className="size-4" />
              <span>Download for Windows</span>
              <ArrowUpRight className="size-4 opacity-75" />
            </a>
          </motion.div>
        </div>
      </section>

      {/* Feature Highlights */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-6 border-t border-border/50">
        <div className="flex items-start gap-3">
          <div className="size-8 rounded-lg bg-primary/10 flex items-center justify-center text-primary shrink-0 mt-0.5">
            <ShieldCheck className="size-4" />
          </div>
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-foreground">
              Local-First Privacy
            </h3>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Stored on your device first. No account required to start writing.
            </p>
          </div>
        </div>

        <div className="flex items-start gap-3">
          <div className="size-8 rounded-lg bg-primary/10 flex items-center justify-center text-primary shrink-0 mt-0.5">
            <FolderLock className="size-4" />
          </div>
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-foreground">
              Locked Folders
            </h3>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Protect private notes behind biometrics and custom PINs.
            </p>
          </div>
        </div>

        <div className="flex items-start gap-3">
          <div className="size-8 rounded-lg bg-primary/10 flex items-center justify-center text-primary shrink-0 mt-0.5">
            <Sparkles className="size-4" />
          </div>
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-foreground">
              AI Thought Partner
            </h3>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Brainstorm and organize your ideas whenever you need them.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
