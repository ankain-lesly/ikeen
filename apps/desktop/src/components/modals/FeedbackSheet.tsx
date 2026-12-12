import * as React from "react";
import { FEEDBACK_CATEGORIES, type FeedbackCategory } from "@repo/types";
import { AnimatePresence, motion } from "motion/react";
import { CheckCircle2, Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";

import { submitFeedback } from "@/lib/api/feedback-api";
import { useAuthStore } from "@/stores/use-auth-store";
import { useFeedbackStore } from "@/stores/use-feedback-store";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

const RATING_OPTIONS = [
  { value: 1, emoji: "😞", label: "Terrible" },
  { value: 2, emoji: "🙁", label: "Poor" },
  { value: 3, emoji: "😐", label: "Okay" },
  { value: 4, emoji: "😊", label: "Good" },
  { value: 5, emoji: "🤩", label: "Love it" },
] as const;

const POSITIVE_TAGS = [
  "Fast & smooth",
  "Love the AI Agent",
  "Clean design",
  "Reliable sync",
  "Great organization",
] as const;

const CONSTRUCTIVE_TAGS = [
  "Bug or crash",
  "Sync issue",
  "Missing feature",
  "Confusing UI",
  "Slow performance",
] as const;

const CATEGORY_LABELS: Record<FeedbackCategory, string> = {
  bug: "Bug",
  feature: "Feature Request",
  ux: "UX / Design",
  performance: "Sync & Performance",
  other: "Other",
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function FeedbackSheet() {
  const open = useFeedbackStore((s) => s.open);
  const setOpen = useFeedbackStore((s) => s.setOpen);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);

  const [rating, setRating] = React.useState<number | null>(null);
  const [selectedTags, setSelectedTags] = React.useState<string[]>([]);
  const [category, setCategory] = React.useState<string>("other");
  const [message, setMessage] = React.useState("");
  const [contactEmail, setContactEmail] = React.useState("");
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [submitted, setSubmitted] = React.useState(false);

  const resetForm = React.useCallback(() => {
    setRating(null);
    setSelectedTags([]);
    setCategory("other");
    setMessage("");
    setContactEmail("");
    setSubmitted(false);
    setIsSubmitting(false);
  }, []);

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (!nextOpen) {
      window.setTimeout(resetForm, 200);
    }
  };

  const handleSelectRating = (nextRating: number) => {
    const prevPositive = rating !== null && rating >= 4;
    const nextPositive = nextRating >= 4;
    if (rating !== null && prevPositive !== nextPositive) {
      setSelectedTags([]);
    }
    setRating(nextRating);
  };

  const toggleTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag],
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (rating === null || isSubmitting) return;

    const trimmedEmail = contactEmail.trim();
    if (!isAuthenticated && trimmedEmail && !EMAIL_RE.test(trimmedEmail)) {
      toast.error("Please enter a valid email address");
      return;
    }

    setIsSubmitting(true);
    try {
      await submitFeedback({
        rating,
        category,
        tags: selectedTags,
        message: message.trim() || undefined,
        contactEmail: !isAuthenticated && trimmedEmail ? trimmedEmail : undefined,
      });
      setSubmitted(true);
    } catch {
      toast.error("Failed to send feedback. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const activeRatingOption = RATING_OPTIONS.find((r) => r.value === rating);
  const contextualTags =
    rating !== null && rating >= 4 ? POSITIVE_TAGS : CONSTRUCTIVE_TAGS;

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <SheetContent
        side="right"
        className="w-full sm:max-w-md overflow-y-auto p-6"
      >
        <AnimatePresence mode="wait">
          {submitted ? (
            <motion.div
              key="thank-you"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.2 }}
              className="flex flex-col items-center justify-center text-center py-12 gap-5"
            >
              <div className="relative flex size-14 items-center justify-center rounded-2xl bg-primary/15 text-primary">
                <CheckCircle2 className="size-7" />
                <Sparkles className="size-3.5 absolute -top-1 -right-1 text-primary" />
              </div>

              <div className="space-y-1.5 max-w-xs">
                <SheetTitle className="text-lg font-semibold text-foreground">
                  Thanks for your feedback
                </SheetTitle>
                <SheetDescription className="text-xs leading-relaxed text-muted-foreground">
                  Your thoughts directly shape what we build and polish next in
                  iKeen.
                </SheetDescription>
              </div>

              <div className="flex items-center gap-2 pt-2 w-full max-w-xs">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={resetForm}
                  className="flex-1 text-xs"
                >
                  Send another
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => handleOpenChange(false)}
                  className="flex-1 text-xs"
                >
                  Done
                </Button>
              </div>
            </motion.div>
          ) : (
            <motion.form
              key="form"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15 }}
              onSubmit={(e) => void handleSubmit(e)}
              className="flex flex-col gap-6"
            >
              <SheetHeader className="p-0 text-left space-y-1">
                <SheetTitle className="text-base font-semibold tracking-tight">
                  Share Feedback
                </SheetTitle>
                <SheetDescription className="text-xs text-muted-foreground">
                  How&apos;s your experience with iKeen so far?
                </SheetDescription>
              </SheetHeader>

              {/* Step 1: 5-Point Expressive Sentiment Rating */}
              <div className="space-y-2.5">
                <div className="grid grid-cols-5 gap-2">
                  {RATING_OPTIONS.map((opt) => {
                    const isSelected = rating === opt.value;
                    return (
                      <motion.button
                        key={opt.value}
                        type="button"
                        whileTap={{ scale: 0.92 }}
                        animate={{ scale: isSelected ? 1.06 : 1 }}
                        transition={{ type: "spring", stiffness: 420, damping: 24 }}
                        onClick={() => handleSelectRating(opt.value)}
                        aria-label={`Rate ${opt.value} out of 5: ${opt.label}`}
                        aria-pressed={isSelected}
                        className={cn(
                          "flex flex-col items-center justify-center rounded-xl py-2.5 border transition-colors cursor-pointer",
                          isSelected
                            ? "border-primary bg-primary/10"
                            : "border-border/70 bg-muted/20 hover:bg-muted/50 opacity-75 hover:opacity-100",
                        )}
                      >
                        <span className="text-2xl leading-none select-none">
                          {opt.emoji}
                        </span>
                      </motion.button>
                    );
                  })}
                </div>

                <div className="h-4 text-center">
                  {activeRatingOption ? (
                    <span className="text-xs font-medium text-foreground">
                      {activeRatingOption.label}
                    </span>
                  ) : (
                    <span className="text-[11px] text-muted-foreground">
                      {isAuthenticated
                        ? "Tap a rating to continue"
                        : "Your feedback is anonymous"}
                    </span>
                  )}
                </div>
              </div>

              {/* Step 2: Contextual Tags, Category & Comment */}
              <AnimatePresence initial={false}>
                {rating !== null && (
                  <motion.div
                    key="details"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 4 }}
                    transition={{ duration: 0.2 }}
                    className="flex flex-col gap-5"
                  >
                    {/* Contextual Tag Chips */}
                    <div className="space-y-2">
                      <Label className="text-xs text-muted-foreground">
                        {rating >= 4
                          ? "What stood out most?"
                          : "What could be better?"}
                      </Label>
                      <div className="flex flex-wrap gap-1.5">
                        {contextualTags.map((tag) => {
                          const active = selectedTags.includes(tag);
                          return (
                            <button
                              key={tag}
                              type="button"
                              onClick={() => toggleTag(tag)}
                              className={cn(
                                "rounded-full px-3 py-1 text-xs font-medium border transition-colors cursor-pointer",
                                active
                                  ? "border-primary bg-primary/15 text-foreground"
                                  : "border-border/70 bg-transparent text-muted-foreground hover:text-foreground hover:border-border",
                              )}
                            >
                              {tag}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Category Selector */}
                    <div className="space-y-2">
                      <Label className="text-xs text-muted-foreground">
                        Category
                      </Label>
                      <div className="flex flex-wrap gap-1.5">
                        {FEEDBACK_CATEGORIES.map((cat) => {
                          const active = category === cat;
                          return (
                            <button
                              key={cat}
                              type="button"
                              onClick={() => setCategory(cat)}
                              className={cn(
                                "rounded-lg px-2.5 py-1 text-xs font-medium border transition-colors cursor-pointer",
                                active
                                  ? "border-primary/70 bg-primary/10 text-foreground"
                                  : "border-border/60 bg-transparent text-muted-foreground hover:text-foreground hover:border-border",
                              )}
                            >
                              {CATEGORY_LABELS[cat]}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Optional Comment */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <Label
                          htmlFor="desktop-feedback-message"
                          className="text-xs text-muted-foreground"
                        >
                          Do you have anything to add?
                        </Label>
                        {message.length > 0 && (
                          <span className="text-[10px] font-mono text-muted-foreground">
                            {message.length}/2000
                          </span>
                        )}
                      </div>
                      <Textarea
                        id="desktop-feedback-message"
                        value={message}
                        onChange={(e) => setMessage(e.target.value)}
                        placeholder="Share details, steps to reproduce, or ideas…"
                        maxLength={2000}
                        rows={4}
                        className="resize-none text-xs leading-relaxed"
                      />
                    </div>

                    {/* Optional Follow-up Email (Guests Only) */}
                    {!isAuthenticated && (
                      <div className="space-y-1.5">
                        <Label
                          htmlFor="desktop-feedback-email"
                          className="text-xs text-muted-foreground"
                        >
                          Email for follow-up (optional)
                        </Label>
                        <Input
                          id="desktop-feedback-email"
                          type="email"
                          value={contactEmail}
                          onChange={(e) => setContactEmail(e.target.value)}
                          placeholder="you@example.com"
                          maxLength={255}
                          className="h-8 text-xs"
                        />
                        <p className="text-[11px] text-muted-foreground">
                          Your feedback is anonymous unless you include an email.
                        </p>
                      </div>
                    )}

                    <Button
                      type="submit"
                      disabled={isSubmitting}
                      className="w-full h-9 text-xs font-medium"
                    >
                      {isSubmitting ? (
                        <>
                          <Loader2 className="mr-1.5 size-3.5 animate-spin" />
                          Sending…
                        </>
                      ) : (
                        "Send Feedback"
                      )}
                    </Button>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.form>
          )}
        </AnimatePresence>
      </SheetContent>
    </Sheet>
  );
}
