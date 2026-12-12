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

const CATEGORY_LABELS: Record<string, string> = {
  bug: "Bug",
  feature: "Feature",
  ux: "UI / UX",
  sync: "Sync",
  agent: "AI Agent",
  reminders: "Reminders",
  performance: "Performance",
  other: "Other",
};

const PLATFORM_LABELS: Record<FeedbackPlatform, string> = {
  web: "Web",
  mobile: "Mobile",
  desktop: "Desktop",
};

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

  const items = data?.items ?? [];
  const total = data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="p-6 md:p-8 max-w-7xl mx-auto space-y-6">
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
      <div className="flex flex-col sm:flex-row flex-wrap gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search message, author, email, or path..."
            className="pl-9"
          />
        </div>

        <Select
          value={statusFilter}
          onValueChange={(val) => {
            setStatusFilter((val || "all") as FeedbackStatus | "all");
            setPage(1);
          }}
        >
          <SelectTrigger className="w-full sm:w-36">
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
          <SelectTrigger className="w-full sm:w-40">
            <SelectValue placeholder="Category" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All categories</SelectItem>
            {FEEDBACK_CATEGORIES.map((cat) => (
              <SelectItem key={cat} value={cat}>
                {CATEGORY_LABELS[cat] ?? cat}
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
          <SelectTrigger className="w-full sm:w-36">
            <SelectValue placeholder="Platform" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All platforms</SelectItem>
            <SelectItem value="web">Web</SelectItem>
            <SelectItem value="mobile">Mobile</SelectItem>
            <SelectItem value="desktop">Desktop</SelectItem>
          </SelectContent>
        </Select>

        {hasActiveFilters && (
          <Button
            variant="ghost"
            size="sm"
            onClick={handleResetFilters}
            className="h-8 px-3 text-muted-foreground"
          >
            <X className="h-3.5 w-3.5 mr-1" />
            Clear
          </Button>
        )}
      </div>

      {/* Feedback Triage Table */}
      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-24">Rating</TableHead>
                <TableHead>Category &amp; Tags</TableHead>
                <TableHead className="min-w-[240px]">Message</TableHead>
                <TableHead>Author</TableHead>
                <TableHead className="hidden md:table-cell">Platform</TableHead>
                <TableHead className="hidden sm:table-cell">Date</TableHead>
                <TableHead className="w-32">Status</TableHead>
                <TableHead className="w-12 text-right">
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                Array.from({ length: 6 }).map((_, idx) => (
                  <TableRow key={idx}>
                    <TableCell>
                      <Skeleton className="h-5 w-14" />
                    </TableCell>
                    <TableCell>
                      <Skeleton className="h-5 w-28" />
                    </TableCell>
                    <TableCell>
                      <Skeleton className="h-4 w-56" />
                    </TableCell>
                    <TableCell>
                      <Skeleton className="h-4 w-32" />
                    </TableCell>
                    <TableCell className="hidden md:table-cell">
                      <Skeleton className="h-4 w-16" />
                    </TableCell>
                    <TableCell className="hidden sm:table-cell">
                      <Skeleton className="h-4 w-16" />
                    </TableCell>
                    <TableCell>
                      <Skeleton className="h-7 w-24" />
                    </TableCell>
                    <TableCell>
                      <Skeleton className="h-7 w-7 ml-auto" />
                    </TableCell>
                  </TableRow>
                ))
              ) : isError ? (
                <TableRow>
                  <TableCell
                    colSpan={8}
                    className="py-10 text-center text-sm text-destructive"
                  >
                    Failed to load feedback. Try refreshing.
                  </TableCell>
                </TableRow>
              ) : items.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={8}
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
                  const isUpdatingRow =
                    updateStatus.isPending &&
                    updateStatus.variables?.id === row.id;
                  const isDeletingRow =
                    deleteFeedback.isPending &&
                    deleteFeedback.variables === row.id;

                  return (
                    <TableRow key={row.id}>
                      {/* Rating */}
                      <TableCell>
                        <div className="flex items-center gap-1.5 whitespace-nowrap">
                          <span className="text-base leading-none" aria-hidden="true">
                            {RATING_EMOJI[row.rating] ?? "😐"}
                          </span>
                          <span className="text-xs font-medium tabular-nums">
                            {row.rating}/5
                          </span>
                        </div>
                      </TableCell>

                      {/* Category & Tags */}
                      <TableCell>
                        <div className="space-y-1 max-w-[220px]">
                          <span className="text-xs font-medium text-foreground block">
                            {CATEGORY_LABELS[row.category] ?? row.category}
                          </span>
                          {row.tags.length > 0 && (
                            <div className="flex flex-wrap gap-1">
                              {row.tags.map((tag) => (
                                <Badge
                                  key={tag}
                                  variant="secondary"
                                  className="text-[10px] font-normal px-1.5 py-0"
                                >
                                  {tag}
                                </Badge>
                              ))}
                            </div>
                          )}
                        </div>
                      </TableCell>

                      {/* Message */}
                      <TableCell>
                        <div className="max-w-sm space-y-0.5">
                          <p
                            className={`text-sm whitespace-pre-wrap break-words ${
                              row.message
                                ? "text-foreground"
                                : "text-muted-foreground italic"
                            }`}
                          >
                            {row.message || "No comment"}
                          </p>
                          {row.pagePath && (
                            <p className="text-[11px] font-mono text-muted-foreground truncate">
                              {row.pagePath}
                            </p>
                          )}
                        </div>
                      </TableCell>

                      {/* Author */}
                      <TableCell>
                        <div className="min-w-0 max-w-[200px]">
                          <p className="text-xs font-medium text-foreground truncate">
                            {author.primary}
                          </p>
                          {author.secondary && (
                            <p className="text-[11px] text-muted-foreground truncate">
                              {author.secondary}
                            </p>
                          )}
                        </div>
                      </TableCell>

                      {/* Platform */}
                      <TableCell className="hidden md:table-cell text-xs text-muted-foreground">
                        {PLATFORM_LABELS[row.platform] ?? row.platform}
                      </TableCell>

                      {/* Date */}
                      <TableCell className="hidden sm:table-cell text-xs text-muted-foreground whitespace-nowrap">
                        {formatRelativeDate(row.createdAt)}
                      </TableCell>

                      {/* Inline Status Select */}
                      <TableCell>
                        <Select
                          value={row.status}
                          disabled={isUpdatingRow}
                          onValueChange={(val) => {
                            if (val === "open" || val === "resolved") {
                              handleStatusChange(row.id, val);
                            }
                          }}
                        >
                          <SelectTrigger size="sm" className="w-28 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="open">Open</SelectItem>
                            <SelectItem value="resolved">Resolved</SelectItem>
                          </SelectContent>
                        </Select>
                      </TableCell>

                      {/* Delete */}
                      <TableCell className="text-right">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          disabled={isDeletingRow}
                          onClick={() => handleDelete(row.id)}
                          aria-label="Delete feedback"
                          title="Delete feedback"
                          className="text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                        >
                          <Trash2 className="size-4" />
                        </Button>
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
            Showing page {page} of {totalPages} ({total} total)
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
    </div>
  );
}
