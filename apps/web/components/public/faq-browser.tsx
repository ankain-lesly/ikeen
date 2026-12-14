"use client";

import * as React from "react";
import { Search, X } from "lucide-react";

import type { FaqCategory } from "@/lib/content/faq";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

interface FaqBrowserProps {
  categories: readonly FaqCategory[];
}

export function FaqBrowser({ categories }: FaqBrowserProps) {
  const [query, setQuery] = React.useState("");
  const [selectedCategory, setSelectedCategory] = React.useState<string>("all");

  const normalizedQuery = query.trim().toLowerCase();

  const totalCount = React.useMemo(
    () => categories.reduce((sum, cat) => sum + cat.items.length, 0),
    [categories],
  );

  const filteredCategories = React.useMemo(() => {
    return categories
      .filter(
        (category) =>
          selectedCategory === "all" || category.id === selectedCategory,
      )
      .map((category) => {
        if (!normalizedQuery) return category;
        const matchedItems = category.items.filter(
          (item) =>
            item.question.toLowerCase().includes(normalizedQuery) ||
            item.answer.toLowerCase().includes(normalizedQuery),
        );
        return { ...category, items: matchedItems };
      })
      .filter((category) => category.items.length > 0);
  }, [categories, selectedCategory, normalizedQuery]);

  const matchedCount = React.useMemo(
    () => filteredCategories.reduce((sum, cat) => sum + cat.items.length, 0),
    [filteredCategories],
  );

  function handleReset() {
    setQuery("");
    setSelectedCategory("all");
  }

  return (
    <div className="mt-10 space-y-10">
      {/* Search + Category filter controls */}
      <div className="space-y-4">
        <div className="relative max-w-xl">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search questions about sync, Scratchpad, AI Agent, MCP, pricing..."
            aria-label="Search frequently asked questions"
            className="h-11 rounded-xl bg-card pl-10 pr-10 text-sm"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear search"
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
            >
              <X className="size-4" />
            </button>
          )}
        </div>

        <div
          className="flex flex-wrap items-center gap-2"
          role="tablist"
          aria-label="FAQ categories"
        >
          <button
            type="button"
            role="tab"
            aria-selected={selectedCategory === "all"}
            onClick={() => setSelectedCategory("all")}
            className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              selectedCategory === "all"
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-card text-muted-foreground hover:text-foreground"
            }`}
          >
            All ({totalCount})
          </button>

          {categories.map((category) => {
            const isActive = selectedCategory === category.id;
            return (
              <button
                key={category.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setSelectedCategory(category.id)}
                className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  isActive
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card text-muted-foreground hover:text-foreground"
                }`}
              >
                {category.title} ({category.items.length})
              </button>
            );
          })}
        </div>

        {(normalizedQuery || selectedCategory !== "all") && (
          <p className="text-xs text-muted-foreground">
            Showing {matchedCount} {matchedCount === 1 ? "result" : "results"}
            {normalizedQuery ? ` for "${query.trim()}"` : ""}
          </p>
        )}
      </div>

      {/* Results or empty state */}
      {filteredCategories.length === 0 ? (
        <div className="rounded-3xl border border-border bg-card/60 p-10 text-center space-y-4">
          <h2 className="font-heading text-lg font-bold text-foreground">
            No matching questions found
          </h2>
          <p className="text-sm text-muted-foreground max-w-md mx-auto">
            Try another keyword or clear your category filter to browse all
            answers.
          </p>
          <Button type="button" variant="outline" onClick={handleReset}>
            Reset filters
          </Button>
        </div>
      ) : (
        <div className="space-y-14">
          {filteredCategories.map((category) => (
            <section key={category.id} id={category.id} className="space-y-6">
              <div className="space-y-1.5">
                <h2 className="font-heading text-2xl font-bold tracking-tight text-foreground">
                  {category.title}
                </h2>
                <p className="text-sm text-muted-foreground">
                  {category.description}
                </p>
              </div>

              <div className="divide-y divide-border border-y border-border">
                {category.items.map((item, idx) => (
                  <details
                    key={item.question}
                    open={idx === 0 || Boolean(normalizedQuery)}
                    className="group py-5"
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
                    <p className="mt-3 max-w-3xl text-sm leading-relaxed text-muted-foreground sm:text-base">
                      {item.answer}
                    </p>
                  </details>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
