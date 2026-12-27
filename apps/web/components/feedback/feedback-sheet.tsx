"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import toast from "react-hot-toast";
import { CheckCircle2, MessageSquarePlus, Send } from "lucide-react";
import {
  FEEDBACK_CATEGORIES,
  FEEDBACK_CATEGORY_LABELS,
  FEEDBACK_CONSTRUCTIVE_TAGS,
  FEEDBACK_POSITIVE_TAGS,
  FEEDBACK_SENTIMENT_EMOJIS as SENTIMENT_OPTIONS,
  type FeedbackCategory,
} from "@repo/types";

import { useSubmitFeedback } from "@/lib/api/feedback.api";
import { useAuthStore } from "@/lib/stores/auth-store";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { NewBadge } from "@/components/ui/new-badge";
import { markFeatureSeen, triggerFeatureGuide } from "@/lib/stores/feature-discovery-store";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";


interface FeedbackSheetProps {
  trigger?: React.ReactElement;
  onOpenChange?: (open: boolean) => void;
}

export function FeedbackSheet({ trigger, onOpenChange }: FeedbackSheetProps) {
  const pathname = usePathname();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const submitFeedback = useSubmitFeedback();

  const [open, setOpen] = React.useState(false);
  const [rating, setRating] = React.useState<number | null>(null);
  const [selectedTags, setSelectedTags] = React.useState<string[]>([]);
  const [category, setCategory] = React.useState<FeedbackCategory>("other");
  const [message, setMessage] = React.useState("");
  const [contactEmail, setContactEmail] = React.useState("");
  const [hasOptedIn, setHasOptedIn] = React.useState(false);
  const [submitted, setSubmitted] = React.useState(false);

  const resetForm = React.useCallback(() => {
    setHasOptedIn(false);
    setRating(null);
    setSelectedTags([]);
    setCategory("other");
    setMessage("");
    setContactEmail("");
    setSubmitted(false);
  }, []);

  const handleOpenChange = React.useCallback(
    (nextOpen: boolean) => {
      setOpen(nextOpen);
      onOpenChange?.(nextOpen);
      if (nextOpen) {
        markFeatureSeen("feedback");
      } else {
        resetForm();
      }
    },
    [onOpenChange, resetForm],
  );

  const handleSelectRating = (nextRating: number) => {
    const prevIsPositive = rating !== null && rating >= 4;
    const nextIsPositive = nextRating >= 4;
    if (rating !== null && prevIsPositive !== nextIsPositive) {
      setSelectedTags([]);
    }
    setRating(nextRating);
  };

  const toggleTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag],
    );
  };

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (rating === null) return;

    const trimmedEmail = contactEmail.trim();
    const trimmedMessage = message.trim();

    submitFeedback.mutate(
      {
        rating,
        category,
        tags: selectedTags,
        message: trimmedMessage || undefined,
        contactEmail: !isAuthenticated && trimmedEmail ? trimmedEmail : undefined,
        platform: "web",
        pagePath: pathname || undefined,
      },
      {
        onSuccess: () => {
          setSubmitted(true);
        },
        onError: () => {
          toast.error("Failed to send feedback. Please try again.");
        },
      },
    );
  };

  const activeSentiment =
    SENTIMENT_OPTIONS.find((item) => item.rating === rating) ?? null;
  const contextualTags =
    rating !== null && rating >= 4
      ? FEEDBACK_POSITIVE_TAGS
      : FEEDBACK_CONSTRUCTIVE_TAGS;

  const defaultTrigger = (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      onClick={() => triggerFeatureGuide("feedback")}
      className="w-full justify-start gap-2.5 px-3 text-xs font-medium text-muted-foreground hover:bg-muted/40 hover:text-foreground"
    >
      <MessageSquarePlus className="size-4" />
      <span>Send Feedback</span>
      <NewBadge featureId="feedback" className="ml-auto" />
    </Button>
  );

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <SheetTrigger
        className={"border-0 border-transparent"}
        render={trigger ?? defaultTrigger}
      />

      <SheetContent
        side="right"
        className="w-full sm:max-w-md p-0 flex flex-col overflow-hidden">
        {submitted ? (
          <div className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center animate-in fade-in zoom-in-95 duration-200">
            <div className="mb-5 flex size-14 items-center justify-center rounded-full bg-primary/10 text-primary">
              <CheckCircle2 className="size-7" />
            </div>
            <h2 className="font-heading text-xl font-semibold tracking-tight text-foreground">
              Thank you for your feedback!
            </h2>
            <p className="mt-2 max-w-xs text-sm text-muted-foreground">
              Your thoughts help us make iKeen faster, cleaner, and more useful
              every day.
            </p>
            <div className="mt-8 flex w-full max-w-xs flex-col gap-2">
              <Button
                type="button"
                onClick={() => handleOpenChange(false)}
                className="w-full">
                Done
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  resetForm();
                  setHasOptedIn(true);
                }}
                className="w-full text-muted-foreground">
                Send another
              </Button>
            </div>
          </div>
        ) : !hasOptedIn ? (
          <div className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center">
            <SheetHeader className="items-center text-center">
              <SheetTitle className="font-heading text-xl font-semibold tracking-tight text-foreground">
                Help us improve iKeen
              </SheetTitle>
              <SheetDescription className="mt-2 max-w-xs text-sm text-muted-foreground">
                Share a quick rating, report an issue, or suggest a feature.
                It&apos;s completely optional and takes less than a minute.
              </SheetDescription>
            </SheetHeader>
            <div className="mt-8 flex w-full max-w-xs flex-col gap-2">
              <Button
                type="button"
                onClick={() => setHasOptedIn(true)}
                className="w-full">
                Start Feedback
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={() => handleOpenChange(false)}
                className="w-full text-muted-foreground">
                Not now
              </Button>
            </div>
          </div>
        ) : (
          <>
            <SheetHeader className="border-b border-border/60 px-6 py-5 text-left">
              <SheetTitle className="text-lg font-semibold tracking-tight">
                Share Feedback
              </SheetTitle>
              <SheetDescription className="text-xs text-muted-foreground">
                Tell us how your experience has been so we can keep improving.
              </SheetDescription>
            </SheetHeader>

            <form
              onSubmit={handleSubmit}
              className="flex flex-1 flex-col overflow-y-auto px-6 py-5">
              <div className="space-y-6">
                {/* Step 1: 5-point Emoji Sentiment */}
                <div className="space-y-3">
                  <Label className="text-xs font-medium text-foreground">
                    How&apos;s your experience so far?
                  </Label>
                  <div
                    role="radiogroup"
                    aria-label="Experience rating"
                    className="grid grid-cols-5 gap-2">
                    {SENTIMENT_OPTIONS.map((option) => {
                      const isSelected = rating === option.rating;
                      const isDimmed = rating !== null && !isSelected;

                      return (
                        <button
                          key={option.rating}
                          type="button"
                          role="radio"
                          aria-checked={isSelected}
                          aria-label={`${option.rating} out of 5: ${option.label}`}
                          onClick={() => handleSelectRating(option.rating)}
                          className={cn(
                            "flex flex-col items-center justify-center gap-1 rounded-xl border py-3 transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                            isSelected
                              ? "scale-105 border-primary bg-primary/10 shadow-xs"
                              : "border-border/70 bg-muted/20 hover:border-border hover:bg-muted/50",
                            isDimmed && "opacity-55 hover:opacity-100",
                          )}>
                          <span
                            className={cn(
                              "text-2xl leading-none transition-transform duration-150",
                              isSelected && "scale-110",
                            )}
                            aria-hidden="true">
                            {option.emoji}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <div className="min-h-5 text-center">
                    {activeSentiment ? (
                      <p className="text-xs font-medium text-primary animate-in fade-in duration-150">
                        {activeSentiment.label} ({activeSentiment.rating}/5)
                      </p>
                    ) : (
                      <p className="text-xs text-muted-foreground">
                        Select a rating to continue
                      </p>
                    )}
                  </div>
                </div>

                {/* Step 2: Contextual Details (revealed once a rating is chosen) */}
                {rating !== null && (
                  <div className="space-y-5 animate-in fade-in slide-in-from-bottom-2 duration-200">
                    {/* Contextual Tag Chips */}
                    <div className="space-y-2.5">
                      <Label className="text-xs font-medium text-foreground">
                        {rating >= 4
                          ? "What did you like most?"
                          : "What could we do better?"}
                      </Label>
                      <div className="flex flex-wrap gap-1.5">
                        {contextualTags.map((tag) => {
                          const isSelected = selectedTags.includes(tag);
                          return (
                            <button
                              key={tag}
                              type="button"
                              aria-pressed={isSelected}
                              onClick={() => toggleTag(tag)}
                              className={cn(
                                "rounded-full border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                                isSelected
                                  ? "border-primary bg-primary text-primary-foreground"
                                  : "border-border/80 bg-background text-muted-foreground hover:border-foreground/30 hover:text-foreground",
                              )}>
                              {tag}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Category Selector */}
                    <div className="space-y-2.5">
                      <Label className="text-xs font-medium text-foreground">
                        Category
                      </Label>
                      <div className="flex flex-wrap gap-1.5">
                        {FEEDBACK_CATEGORIES.map((item) => {
                          const isSelected = category === item;
                          return (
                            <button
                              key={item}
                              type="button"
                              aria-pressed={isSelected}
                              onClick={() => setCategory(item)}
                              className={cn(
                                "rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer",
                                isSelected
                                  ? "border-primary/40 bg-primary/15 text-primary"
                                  : "border-border/70 bg-muted/20 text-muted-foreground hover:bg-muted/50 hover:text-foreground",
                              )}>
                              {FEEDBACK_CATEGORY_LABELS[item]}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Comment Textarea */}
                    <div className="space-y-2">
                      <Label
                        htmlFor="feedback-message"
                        className="text-xs font-medium text-foreground">
                        Do you have anything to add?{" "}
                        <span className="font-normal text-muted-foreground">
                          (optional)
                        </span>
                      </Label>
                      <Textarea
                        id="feedback-message"
                        value={message}
                        onChange={(e) => setMessage(e.target.value)}
                        placeholder="Share details, ideas, or steps to reproduce..."
                        rows={4}
                        maxLength={2000}
                        className="resize-none text-sm"
                      />
                    </div>

                    {/* Anonymous Email Field when signed out */}
                    {!isAuthenticated && (
                      <div className="space-y-2 rounded-lg border border-border/60 bg-muted/20 p-3">
                        <p className="text-xs text-muted-foreground">
                          Your feedback is anonymous. Leave an email if
                          you&apos;d like us to follow up.
                        </p>
                        <Input
                          type="email"
                          value={contactEmail}
                          onChange={(e) => setContactEmail(e.target.value)}
                          placeholder="you@example.com (optional)"
                          maxLength={255}
                          className="h-8 bg-background text-xs"
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Submit Footer */}
              {rating !== null && (
                <div className="mt-auto pt-6">
                  <Button
                    type="submit"
                    disabled={submitFeedback.isPending}
                    className="w-full gap-2">
                    {submitFeedback.isPending ? (
                      <>
                        <Spinner className="size-4" />
                        <span>Sending...</span>
                      </>
                    ) : (
                      <>
                        <Send className="size-3.5" />
                        <span>Submit Feedback</span>
                      </>
                    )}
                  </Button>
                </div>
              )}
            </form>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
