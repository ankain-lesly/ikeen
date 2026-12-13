"use client";

import * as React from "react";
import toast from "react-hot-toast";
import {
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Search,
  ShieldAlert,
  Trash2,
  X,
} from "lucide-react";
import {
  FEEDBACK_CATEGORIES,
  FEEDBACK_CATEGORY_LABELS,
  type FeedbackCategory,
  type FeedbackItem,
  type FeedbackPlatform,
  type FeedbackStatus,
} from "@repo/types";

import {
  useAdminFeedback,
  useDeleteFeedback,
  useUpdateFeedbackStatus,
  type AdminFeedbackFilters,
} from "@/lib/api/feedback.api";
import { useAuthHydration, useAuthStore } from "@/lib/stores/auth-store";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

const PAGE_SIZE = 20;

const RATING_EMOJI: Record<number, string> = {
  1: "😠",
  2: "😕",
  3: "😐",
  4: "🙂",
  5: "😍",
};

const PLATFORM_LABELS: Record<FeedbackPlatform, string> = {
  web: "Web",
  mobile: "Mobile",
  desktop: "Desktop",
};

function getCategoryLabel(category: string): string {
  return (
    FEEDBACK_CATEGORY_LABELS[category as FeedbackCategory] ?? category
  );
}

function formatRelativeDate(dateString: string): string {
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return "—";
  const diffMs = Date.now() - date.getTime();
  const mins = Math.floor(diffMs / 60000);
  const hours = Math.floor(diffMs / 3600000);
  const days = Math.floor(diffMs / 86400000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  if (hours < 24) return `${hours}h ago`;
  if (days < 7) return `${days}d ago`;
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function formatFullDate(dateString: string): string {
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function getAuthorDisplay(item: FeedbackItem): {
  primary: string;
  secondary?: string;
} {
  if (item.user) {
    const fullName = `${item.user.firstName} ${item.user.lastName}`.trim();
    return {
      primary: fullName || item.user.username || item.user.email,
      secondary: item.user.email,
    };
  }
  return {
    primary: "Anonymous",
    secondary: item.contactEmail ?? undefined,
  };
}

export default function DashboardFeedbackPage() {
  const isHydrated = useAuthHydration();
  const { user } = useAuthStore();

  const [searchInput, setSearchInput] = React.useState("");
  const [debouncedSearch, setDebouncedSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<
    FeedbackStatus | "all"
  >("all");
  const [categoryFilter, setCategoryFilter] = React.useState<
    FeedbackCategory | "all"
  >("all");
  const [platformFilter, setPlatformFilter] = React.useState<
    FeedbackPlatform | "all"
  >("all");
  const [page, setPage] = React.useState(1);
  const [selectedId, setSelectedId] = React.useState<string | null>(null);

  React.useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const filters: AdminFeedbackFilters = React.useMemo(
    () => ({
      status: statusFilter === "all" ? undefined : statusFilter,
      category: categoryFilter === "all" ? undefined : categoryFilter,
      platform: platformFilter === "all" ? undefined : platformFilter,
      search: debouncedSearch || undefined,
      limit: PAGE_SIZE,
      offset: (page - 1) * PAGE_SIZE,
    }),
    [statusFilter, categoryFilter, platformFilter, debouncedSearch, page],
  );

  const isAdmin = Boolean(user && user.type === "admin");

  const { data, isLoading, isFetching, isError, refetch } = useAdminFeedback(
    filters,
    isHydrated && isAdmin,
  );
  const updateStatus = useUpdateFeedbackStatus();
  const deleteFeedback = useDeleteFeedback();

  const items = data?.items ?? [];
  const total = data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const selectedItem = React.useMemo(
    () => items.find((item) => item.id === selectedId) ?? null,
    [items, selectedId],
  );

  const hasActiveFilters =
    Boolean(debouncedSearch) ||
    statusFilter !== "all" ||
    categoryFilter !== "all" ||
    platformFilter !== "all";

  const handleResetFilters = () => {
    setSearchInput("");
    setDebouncedSearch("");
    setStatusFilter("all");
    setCategoryFilter("all");
    setPlatformFilter("all");
    setPage(1);
  };

  const handleStatusChange = (id: string, status: FeedbackStatus) => {
    updateStatus.mutate(
      { id, status },
      {
        onSuccess: () => {
          toast.success(
            status === "resolved"
              ? "Marked as resolved"
              : "Reopened feedback",
          );
        },
        onError: () => {
          toast.error("Failed to update feedback status");
        },
      },
    );
  };

  const handleDelete = (id: string) => {
    deleteFeedback.mutate(id, {
      onSuccess: () => {
        toast.success("Feedback deleted");
        if (selectedId === id) {
          setSelectedId(null);
        }
      },
      onError: () => {
        toast.error("Failed to delete feedback");
      },
    });
  };

  if (isHydrated && !isAdmin) {
    return (
      <div className="p-6 md:p-10 max-w-2xl mx-auto">
        <Card>
          <CardContent className="p-8 text-center space-y-3">
            <ShieldAlert className="h-10 w-10 text-destructive mx-auto" />
            <h1 className="text-lg font-semibold">Admin Access Required</h1>
            <p className="text-sm text-muted-foreground">
              Only administrators can review and manage user feedback.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const selectedAuthor = selectedItem ? getAuthorDisplay(selectedItem) : null;
  const isUpdatingSelected =
    Boolean(selectedItem) &&
    updateStatus.isPending &&
    updateStatus.variables?.id === selectedItem?.id;
  const isDeletingSelected =
    Boolean(selectedItem) &&
    deleteFeedback.isPending &&
    deleteFeedback.variables === selectedItem?.id;

  return (
    <div className="p-4 sm:p-6 md:p-8 max-w-7xl mx-auto space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Feedback</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Triage product ratings, bug reports, and feature requests across
            platforms.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void refetch()}
          disabled={isFetching}
          className="self-start sm:self-auto"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 mr-2 ${isFetching ? "animate-spin" : ""}`}
          />
          Refresh
        </Button>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row flex-wrap gap-2.5">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search message, author, email, or path..."
            className="pl-9"
          />
        </div>

        <div className="grid grid-cols-3 sm:flex gap-2">
          <Select
            value={statusFilter}
            onValueChange={(val) => {
              setStatusFilter((val || "all") as FeedbackStatus | "all");
              setPage(1);
            }}
          >
            <SelectTrigger className="w-full sm:w-32">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              <SelectItem value="open">Open</SelectItem>
              <SelectItem value="resolved">Resolved</SelectItem>
            </SelectContent>
          </Select>

          <Select
            value={categoryFilter}
            onValueChange={(val) => {
              setCategoryFilter((val || "all") as FeedbackCategory | "all");
              setPage(1);
            }}
          >
            <SelectTrigger className="w-full sm:w-36">
              <SelectValue placeholder="Category" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All categories</SelectItem>
              {FEEDBACK_CATEGORIES.map((cat) => (
                <SelectItem key={cat} value={cat}>
                  {FEEDBACK_CATEGORY_LABELS[cat]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={platformFilter}
            onValueChange={(val) => {
              setPlatformFilter((val || "all") as FeedbackPlatform | "all");
              setPage(1);
            }}
          >
            <SelectTrigger className="w-full sm:w-32">
              <SelectValue placeholder="Platform" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All platforms</SelectItem>
              <SelectItem value="web">Web</SelectItem>
              <SelectItem value="mobile">Mobile</SelectItem>
              <SelectItem value="desktop">Desktop</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {hasActiveFilters && (
          <Button
            variant="ghost"
            size="sm"
            onClick={handleResetFilters}
            className="h-8 px-3 text-muted-foreground self-start sm:self-center"
          >
            <X className="h-3.5 w-3.5 mr-1" />
            Clear
          </Button>
        )}
      </div>

      {/* Responsive Feedback Table (Zero horizontal scroll on mobile) */}
      <Card>
        <CardContent className="p-0">
          <Table className="table-fixed w-full">
            <TableHeader>
              <TableRow>
                <TableHead className="w-auto">Feedback</TableHead>
                <TableHead className="hidden sm:table-cell w-44">
                  Author
                </TableHead>
                <TableHead className="hidden md:table-cell w-24">
                  Platform
                </TableHead>
                <TableHead className="hidden lg:table-cell w-28">
                  Date
                </TableHead>
                <TableHead className="w-24 text-right">Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                Array.from({ length: 6 }).map((_, idx) => (
                  <TableRow key={idx}>
                    <TableCell>
                      <div className="space-y-1.5">
                        <Skeleton className="h-4 w-32" />
                        <Skeleton className="h-3.5 w-52 max-w-full" />
                      </div>
                    </TableCell>
                    <TableCell className="hidden sm:table-cell">
                      <Skeleton className="h-4 w-28" />
                    </TableCell>
                    <TableCell className="hidden md:table-cell">
                      <Skeleton className="h-4 w-14" />
                    </TableCell>
                    <TableCell className="hidden lg:table-cell">
                      <Skeleton className="h-4 w-16" />
                    </TableCell>
                    <TableCell className="text-right">
                      <Skeleton className="h-5 w-16 ml-auto" />
                    </TableCell>
                  </TableRow>
                ))
              ) : isError ? (
                <TableRow>
                  <TableCell
                    colSpan={5}
                    className="py-10 text-center text-sm text-destructive"
                  >
                    Failed to load feedback. Try refreshing.
                  </TableCell>
                </TableRow>
              ) : items.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={5}
                    className="py-10 text-center text-sm text-muted-foreground"
                  >
                    {hasActiveFilters
                      ? "No feedback matches the current filters."
                      : "No feedback submitted yet."}
                  </TableCell>
                </TableRow>
              ) : (
                items.map((row) => {
                  const author = getAuthorDisplay(row);

                  return (
                    <TableRow
                      key={row.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => setSelectedId(row.id)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setSelectedId(row.id);
                        }
                      }}
                      className="cursor-pointer hover:bg-muted/40 focus-visible:outline-none focus-visible:bg-muted/50"
                    >
                      {/* Main Feedback Cell */}
                      <TableCell className="py-3">
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="text-base leading-none shrink-0"
                              aria-hidden="true"
                            >
                              {RATING_EMOJI[row.rating] ?? "😐"}
                            </span>
                            <span className="text-xs font-medium tabular-nums shrink-0">
                              {row.rating}/5
                            </span>
                            <span className="text-muted-foreground/50 shrink-0">
                              ·
                            </span>
                            <span className="text-xs font-medium text-foreground truncate">
                              {getCategoryLabel(row.category)}
                            </span>
                            {row.tags.length > 0 && (
                              <span className="hidden sm:inline text-[11px] text-muted-foreground shrink-0">
                                ({row.tags.length}{" "}
                                {row.tags.length === 1 ? "tag" : "tags"})
                              </span>
                            )}
                          </div>

                          <p
                            className={`text-xs truncate ${
                              row.message
                                ? "text-muted-foreground"
                                : "text-muted-foreground/60 italic"
                            }`}
                          >
                            {row.message || "No comment"}
                          </p>

                          {/* Mobile-only compact metadata line */}
                          <p className="sm:hidden text-[11px] text-muted-foreground/80 truncate">
                            {author.primary} ·{" "}
                            {PLATFORM_LABELS[row.platform] ?? row.platform} ·{" "}
                            {formatRelativeDate(row.createdAt)}
                          </p>
                        </div>
                      </TableCell>

                      {/* Author */}
                      <TableCell className="hidden sm:table-cell">
                        <p className="text-xs font-medium text-foreground truncate">
                          {author.primary}
                        </p>
                      </TableCell>

                      {/* Platform */}
                      <TableCell className="hidden md:table-cell text-xs text-muted-foreground">
                        {PLATFORM_LABELS[row.platform] ?? row.platform}
                      </TableCell>

                      {/* Date */}
                      <TableCell className="hidden lg:table-cell text-xs text-muted-foreground whitespace-nowrap">
                        {formatRelativeDate(row.createdAt)}
                      </TableCell>

                      {/* Status */}
                      <TableCell className="text-right">
                        <Badge
                          variant={
                            row.status === "resolved" ? "secondary" : "outline"
                          }
                          className="text-[11px] font-medium capitalize"
                        >
                          {row.status}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>
            Page {page} of {totalPages} ({total} total)
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1 || isFetching}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft className="h-4 w-4 mr-1" />
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages || isFetching}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Next
              <ChevronRight className="h-4 w-4 ml-1" />
            </Button>
          </div>
        </div>
      )}

      {/* Feedback Details Sheet */}
      <Sheet
        open={Boolean(selectedItem)}
        onOpenChange={(open) => {
          if (!open) setSelectedId(null);
        }}
      >
        <SheetContent
          side="right"
          className="w-full sm:max-w-md p-0 flex flex-col overflow-hidden"
        >
          {selectedItem && selectedAuthor && (
            <>
              <SheetHeader className="border-b border-border/60 px-6 py-5 text-left">
                <div className="flex items-center gap-2.5">
                  <span className="text-2xl leading-none" aria-hidden="true">
                    {RATING_EMOJI[selectedItem.rating] ?? "😐"}
                  </span>
                  <div>
                    <SheetTitle className="text-base font-semibold">
                      {getCategoryLabel(selectedItem.category)} ·{" "}
                      {selectedItem.rating}/5
                    </SheetTitle>
                    <SheetDescription className="text-xs text-muted-foreground">
                      {formatFullDate(selectedItem.createdAt)}
                    </SheetDescription>
                  </div>
                </div>
              </SheetHeader>

              <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
                {/* Status */}
                <div className="flex items-center justify-between gap-4">
                  <span className="text-xs font-medium text-muted-foreground">
                    Status
                  </span>
                  <Select
                    value={selectedItem.status}
                    disabled={isUpdatingSelected}
                    onValueChange={(val) => {
                      if (val === "open" || val === "resolved") {
                        handleStatusChange(selectedItem.id, val);
                      }
                    }}
                  >
                    <SelectTrigger size="sm" className="w-32 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="open">Open</SelectItem>
                      <SelectItem value="resolved">Resolved</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {/* Tags */}
                {selectedItem.tags.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-muted-foreground">
                      Tags
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {selectedItem.tags.map((tag) => (
                        <Badge
                          key={tag}
                          variant="secondary"
                          className="text-xs font-normal"
                        >
                          {tag}
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}

                {/* Full Message */}
                <div className="space-y-2">
                  <p className="text-xs font-medium text-muted-foreground">
                    Message
                  </p>
                  <div className="rounded-lg border border-border/60 bg-muted/20 p-3.5">
                    <p
                      className={`text-sm whitespace-pre-wrap break-words leading-relaxed ${
                        selectedItem.message
                          ? "text-foreground"
                          : "text-muted-foreground italic"
                      }`}
                    >
                      {selectedItem.message || "No additional comment provided."}
                    </p>
                  </div>
                </div>

                {/* Metadata */}
                <div className="space-y-2.5 border-t border-border/60 pt-4 text-xs">
                  <div className="flex items-start justify-between gap-4">
                    <span className="text-muted-foreground shrink-0">
                      Author
                    </span>
                    <div className="text-right min-w-0">
                      <p className="font-medium text-foreground truncate">
                        {selectedAuthor.primary}
                      </p>
                      {selectedAuthor.secondary && (
                        <p className="text-muted-foreground truncate">
                          {selectedAuthor.secondary}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-4">
                    <span className="text-muted-foreground">Platform</span>
                    <span className="font-medium text-foreground">
                      {PLATFORM_LABELS[selectedItem.platform] ??
                        selectedItem.platform}
                    </span>
                  </div>

                  {selectedItem.appVersion && (
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-muted-foreground">App version</span>
                      <span className="font-mono text-foreground">
                        {selectedItem.appVersion}
                      </span>
                    </div>
                  )}

                  {selectedItem.pagePath && (
                    <div className="flex items-start justify-between gap-4">
                      <span className="text-muted-foreground shrink-0">
                        Page path
                      </span>
                      <span className="font-mono text-foreground break-all text-right">
                        {selectedItem.pagePath}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              <SheetFooter className="border-t border-border/60 px-6 py-4">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isDeletingSelected}
                  onClick={() => handleDelete(selectedItem.id)}
                  className="w-full text-destructive hover:text-destructive hover:bg-destructive/10 border-destructive/30"
                >
                  <Trash2 className="size-3.5 mr-2" />
                  Delete Feedback
                </Button>
              </SheetFooter>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
