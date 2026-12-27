"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  File,
  FileText,
  Headphones,
  Image as ImageIcon,
  Images,
  Info,
  Loader2,
  MoreVertical,
  Play,
  Share2,
} from "lucide-react";
import { toast } from "sonner";
import {
  classifyMediaKind,
  formatFileSize,
  getAvailableMediaFilters,
  getAvailableMediaFiltersFromSummary,
  groupMediaByDate,
  type LibraryFilter,
  type LibraryScope,
  type UserMediaItem,
} from "@repo/types";
import { formatDate } from "@repo/utils";

import {
  useInfiniteUserMedia,
  useUserMediaSummary,
} from "@/lib/api/media.api";
import { useUpdateUserSettings } from "@/lib/api/user-settings.api";
import { Button } from "@/components/ui/button";
import { NewBadge } from "@/components/ui/new-badge";
import { markFeatureSeen } from "@/lib/stores/feature-discovery-store";
import { MasonryGrid } from "@/components/ui/masonry-grid";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";

function LibraryPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const scope: LibraryScope =
    searchParams.get("scope") === "generated" ? "generated" : "notes";

  const [filter, setFilter] = React.useState<LibraryFilter>("all");
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [isDetailsOpen, setIsDetailsOpen] = React.useState(false);
  const [swipeOffsetX, setSwipeOffsetX] = React.useState(0);

  React.useEffect(() => {
    markFeatureSeen("library");
  }, []);

  const loadMoreRef = React.useRef<HTMLDivElement | null>(null);
  const touchStartRef = React.useRef<{ x: number; y: number } | null>(null);
  const pushedHistoryRef = React.useRef(false);

  const { data: summary } = useUserMediaSummary({ folder: scope });
  const {
    data,
    isLoading,
    isError,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
    refetch,
  } = useInfiniteUserMedia({
    folder: scope,
    type: filter !== "all" ? filter : undefined,
  });
  const updateUserSettings = useUpdateUserSettings();

  const handleScopeChange = React.useCallback(
    (nextScope: LibraryScope) => {
      if (nextScope === scope) return;
      setFilter("all");
      setSelectedId(null);
      router.replace(`/app/library?scope=${nextScope}`, { scroll: false });
    },
    [router, scope],
  );

  const allItems = React.useMemo(
    () => data?.pages.flatMap((p) => p.data ?? []) ?? [],
    [data],
  );
  const totalCount = summary?.data?.total ?? allItems.length;

  const availableFilters = React.useMemo(
    () =>
      summary?.data?.counts
        ? getAvailableMediaFiltersFromSummary(summary.data.counts)
        : getAvailableMediaFilters(allItems),
    [summary, allItems],
  );

  const activeFilter: LibraryFilter =
    availableFilters.some((tab) => tab.key === filter) ? filter : "all";

  const filteredItems = allItems;

  const dateSections = React.useMemo(
    () => groupMediaByDate(filteredItems),
    [filteredItems],
  );

  const selectedIndex = React.useMemo(
    () => (selectedId ? filteredItems.findIndex((i) => i.id === selectedId) : -1),
    [filteredItems, selectedId],
  );
  const selected = selectedIndex >= 0 ? filteredItems[selectedIndex] : null;
  const selectedKind = selected ? classifyMediaKind(selected.mimeType) : null;

  // Automatic infinite scroll via IntersectionObserver
  React.useEffect(() => {
    const sentinel = loadMoreRef.current;
    if (!sentinel || !hasNextPage) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && hasNextPage && !isFetchingNextPage) {
          void fetchNextPage();
        }
      },
      { rootMargin: "320px" },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  // Open Lightbox & push browser history entry so native Back closes modal
  const openLightbox = React.useCallback((id: string) => {
    setSelectedId(id);
    setIsDetailsOpen(false);
    setSwipeOffsetX(0);
    if (!pushedHistoryRef.current && typeof window !== "undefined") {
      window.history.pushState({ ikeenLibraryLightbox: true }, "");
      pushedHistoryRef.current = true;
    }
  }, []);

  const closeLightbox = React.useCallback(() => {
    setIsDetailsOpen(false);
    setSelectedId(null);
    setSwipeOffsetX(0);
    if (pushedHistoryRef.current && typeof window !== "undefined") {
      pushedHistoryRef.current = false;
      window.history.back();
    }
  }, []);

  // Intercept browser / Android Back button while Lightbox is open
  React.useEffect(() => {
    const onPopState = () => {
      if (pushedHistoryRef.current) {
        pushedHistoryRef.current = false;
        setIsDetailsOpen(false);
        setSelectedId(null);
        setSwipeOffsetX(0);
      }
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  // Keyboard navigation inside Lightbox
  React.useEffect(() => {
    if (!selected) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (isDetailsOpen) return;
      if (e.key === "ArrowRight" && selectedIndex < filteredItems.length - 1) {
        setSelectedId(filteredItems[selectedIndex + 1].id);
      } else if (e.key === "ArrowLeft" && selectedIndex > 0) {
        setSelectedId(filteredItems[selectedIndex - 1].id);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selected, selectedIndex, filteredItems, isDetailsOpen]);

  // Native touch swipe left/right on Web Lightbox
  const handleTouchStart = React.useCallback((e: React.TouchEvent) => {
    const touch = e.touches[0];
    if (!touch) return;
    touchStartRef.current = { x: touch.clientX, y: touch.clientY };
    setSwipeOffsetX(0);
  }, []);

  const handleTouchMove = React.useCallback((e: React.TouchEvent) => {
    const start = touchStartRef.current;
    const touch = e.touches[0];
    if (!start || !touch) return;
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 8) {
      setSwipeOffsetX(dx * 0.45);
    }
  }, []);

  const handleTouchEnd = React.useCallback(
    (e: React.TouchEvent) => {
      const start = touchStartRef.current;
      const touch = e.changedTouches[0];
      touchStartRef.current = null;
      setSwipeOffsetX(0);
      if (!start || !touch) return;

      const dx = touch.clientX - start.x;
      const dy = touch.clientY - start.y;
      if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy)) return;

      if (dx < 0 && selectedIndex < filteredItems.length - 1) {
        setSelectedId(filteredItems[selectedIndex + 1].id);
      } else if (dx > 0 && selectedIndex > 0) {
        setSelectedId(filteredItems[selectedIndex - 1].id);
      }
    },
    [selectedIndex, filteredItems],
  );

  async function handleCopyUrl(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Link copied");
    } catch {
      toast.error("Failed to copy link");
    }
  }

  async function handleShare(item: UserMediaItem) {
    const title = item.originalFilename || item.filename;
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({ title, url: item.url });
        return;
      } catch {
        // User canceled or unsupported
      }
    }
    await handleCopyUrl(item.url);
  }

  function handleSetAsBackground(item: UserMediaItem) {
    updateUserSettings.mutate(
      { background: { type: "image", value: item.url, opacity: 0.55 } },
      {
        onSuccess: () => toast.success("App background updated"),
        onError: () => toast.error("Failed to set background"),
      },
    );
  }

  const isMasonryMode =
    activeFilter === "all" ||
    activeFilter === "image" ||
    activeFilter === "video";

  return (
    <div className="mx-auto w-full max-w-6xl flex-1 px-4 py-5 sm:px-8 space-y-6">
      {/* Single Quiet Toolbar */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 pb-3">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <div className="flex items-center gap-3">
            <div className="flex items-baseline gap-2">
              <h1 className="text-lg font-semibold tracking-tight text-foreground">
                Library
              </h1>
              {totalCount > 0 && (
                <span className="text-xs font-mono text-muted-foreground">
                  {totalCount}
                </span>
              )}
            </div>

            <div
              role="tablist"
              aria-label="Library scope"
              className="inline-flex items-center rounded-md bg-muted/60 p-0.5 text-xs"
            >
              {(["notes", "generated"] as const).map((tab) => {
                const active = scope === tab;
                return (
                  <button
                    key={tab}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => handleScopeChange(tab)}
                    className={`rounded px-2.5 py-1 text-xs transition-colors cursor-pointer ${
                      active
                        ? "bg-background font-medium text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {tab === "notes" ? "Notes" : "Generated"}
                  </button>
                );
              })}
            </div>
          </div>

          {availableFilters.length > 0 && (
            <nav className="flex items-center gap-4" aria-label="Filter library">
              {availableFilters.map((tab) => {
                const active = activeFilter === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setFilter(tab.key)}
                    className={`border-b-2 pb-1 text-xs transition-colors cursor-pointer ${
                      active
                        ? "border-foreground font-medium text-foreground"
                        : "border-transparent text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </nav>
          )}
        </div>
      </header>

      {/* Content */}
      {isLoading ? (
        <div className="flex items-center justify-center py-24">
          <Loader2 className="size-5 animate-spin text-muted-foreground" />
        </div>
      ) : isError ? (
        <div className="flex flex-col items-center justify-center gap-3 py-20 text-center">
          <p className="text-sm text-muted-foreground">
            Failed to load your Library.
          </p>
          <Button variant="outline" size="sm" onClick={() => void refetch()}>
            Retry
          </Button>
        </div>
      ) : dateSections.length === 0 && !isFetchingNextPage ? (
        <div className="flex flex-col items-center justify-center gap-2 py-24 text-center">
          <Images className="size-7 text-muted-foreground/40" />
          <p className="text-sm text-muted-foreground">
            {scope === "generated"
              ? "No generated assets yet"
              : "No note media found"}
          </p>
        </div>
      ) : (
        <div className="space-y-8">
          {dateSections.map((section) => (
            <section key={section.key} className="space-y-3">
              <h2 className="text-xs font-medium tracking-wide text-muted-foreground">
                {section.label}
              </h2>

              {isMasonryMode ? (
                <MasonryGrid
                  items={section.items}
                  keyExtractor={(item) => item.id}
                  className="columns-2 gap-2.5 sm:columns-3 lg:columns-4 xl:columns-5"
                  itemClassName="mb-2.5"
                  renderItem={(item) => {
                    const kind = classifyMediaKind(item.mimeType);
                    const displayName = item.originalFilename || item.filename;
                    return (
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() => openLightbox(item.id)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            openLightbox(item.id);
                          }
                        }}
                        className="group relative overflow-hidden rounded-lg border border-border/60 bg-muted/30 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        {kind === "image" ? (
                          <img
                            src={item.url}
                            alt={displayName}
                            loading="lazy"
                            className="block w-full h-auto transition-opacity duration-200 group-hover:opacity-95"
                          />
                        ) : kind === "video" ? (
                          <div className="relative bg-black/80">
                            <video
                              src={item.url}
                              muted
                              playsInline
                              preload="metadata"
                              className="block w-full h-auto"
                            />
                            <span className="pointer-events-none absolute top-2 right-2 inline-flex size-6 items-center justify-center rounded-full bg-black/60 text-white">
                              <Play className="size-3 fill-current" />
                            </span>
                          </div>
                        ) : (
                          <div className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-2 p-4">
                            {kind === "audio" ? (
                              <Headphones className="size-5 text-primary" />
                            ) : kind === "document" ? (
                              <FileText className="size-5 text-muted-foreground" />
                            ) : (
                              <File className="size-5 text-muted-foreground" />
                            )}
                            <span className="line-clamp-2 text-center text-xs text-muted-foreground">
                              {displayName}
                            </span>
                          </div>
                        )}

                        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 bg-gradient-to-t from-black/75 via-black/35 to-transparent px-2.5 py-2 opacity-0 transition-opacity group-hover:opacity-100">
                          <span className="truncate text-[11px] font-medium text-white">
                            {displayName}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleCopyUrl(item.url);
                            }}
                            title="Copy URL"
                            className="pointer-events-auto shrink-0 rounded p-1 text-white/80 hover:bg-white/15 hover:text-white"
                          >
                            <Copy className="size-3" />
                          </button>
                        </div>
                      </div>
                    );
                  }}
                />
              ) : (
                <div className="divide-y divide-border/50 rounded-lg border border-border/60 bg-card/40">
                  {section.items.map((item) => {
                    const kind = classifyMediaKind(item.mimeType);
                    const displayName = item.originalFilename || item.filename;
                    return (
                      <div
                        key={item.id}
                        className="flex flex-col gap-3 px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between hover:bg-muted/20 transition-colors"
                      >
                        <button
                          type="button"
                          onClick={() => openLightbox(item.id)}
                          className="flex min-w-0 flex-1 items-center gap-3 text-left cursor-pointer"
                        >
                          {kind === "audio" ? (
                            <Headphones className="size-4 shrink-0 text-primary" />
                          ) : kind === "document" ? (
                            <FileText className="size-4 shrink-0 text-muted-foreground" />
                          ) : (
                            <File className="size-4 shrink-0 text-muted-foreground" />
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm text-foreground">
                              {displayName}
                            </p>
                            <p className="text-xs font-mono text-muted-foreground">
                              {formatFileSize(item.size)} · {formatDate(item.createdAt)}
                            </p>
                          </div>
                        </button>

                        <div className="flex items-center gap-2 shrink-0">
                          {kind === "audio" && (
                            <audio
                              controls
                              src={item.url}
                              className="h-8 w-full sm:w-56"
                            />
                          )}
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => void handleCopyUrl(item.url)}
                            className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
                          >
                            <Copy className="size-3.5" />
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          ))}
        </div>
      )}

      {/* Automatic Infinite Scroll Sentinel */}
      <div ref={loadMoreRef} className="flex justify-center py-6">
        {isFetchingNextPage && (
          <Loader2 className="size-4 animate-spin text-muted-foreground" />
        )}
      </div>

      {/* Native Accessible Modal Lightbox (Screenshot Concept) */}
      <DialogPrimitive.Root
        open={Boolean(selected)}
        onOpenChange={(open) => {
          if (!open) closeLightbox();
        }}
      >
        <DialogPrimitive.Portal>
          <DialogPrimitive.Backdrop className="fixed inset-0 z-40 bg-black" />
          <DialogPrimitive.Popup className="fixed inset-0 z-40 flex flex-col bg-black text-white outline-none select-none">
            {selected && (
              <>
                {/* Screenshot-Clean Top Header: Back | Share, Info, More (⋮) */}
                <div className="flex h-14 items-center justify-between px-2 sm:px-4 shrink-0">
                  <button
                    type="button"
                    onClick={closeLightbox}
                    aria-label="Close preview"
                    className="inline-flex size-10 items-center justify-center rounded-full text-white/90 hover:bg-white/10 cursor-pointer"
                  >
                    <ArrowLeft className="size-5" />
                  </button>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => void handleShare(selected)}
                      aria-label="Share"
                      className="inline-flex size-10 items-center justify-center rounded-full text-white/90 hover:bg-white/10 cursor-pointer"
                    >
                      <Share2 className="size-[19px]" />
                    </button>

                    <button
                      type="button"
                      onClick={() => setIsDetailsOpen(true)}
                      aria-label="File details"
                      className="inline-flex size-10 items-center justify-center rounded-full text-white/90 hover:bg-white/10 cursor-pointer"
                    >
                      <Info className="size-[19px]" />
                    </button>

                    <DropdownMenu>
                      <DropdownMenuTrigger
                        aria-label="More actions"
                        className="inline-flex size-10 items-center justify-center rounded-full text-white/90 hover:bg-white/10 cursor-pointer outline-none"
                      >
                        <MoreVertical className="size-[19px]" />
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="min-w-48">
                        {selectedKind === "image" && (
                          <DropdownMenuItem
                            disabled={updateUserSettings.isPending}
                            onClick={() => {
                              markFeatureSeen("media_set_background");
                              handleSetAsBackground(selected);
                            }}
                          >
                            <ImageIcon className="size-4" />
                            <span>Set as App Background</span>
                            <NewBadge
                              featureId="media_set_background"
                              className="ml-auto"
                            />
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuItem
                          onClick={() => void handleCopyUrl(selected.url)}
                        >
                          <Copy className="size-4" />
                          Copy Link
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onClick={() =>
                            window.open(selected.url, "_blank", "noopener,noreferrer")
                          }
                        >
                          <ExternalLink className="size-4" />
                          Open Original
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </div>

                {/* Unobstructed Swipeable Stage */}
                <div
                  onTouchStart={handleTouchStart}
                  onTouchMove={handleTouchMove}
                  onTouchEnd={handleTouchEnd}
                  className="relative flex-1 flex items-center justify-center overflow-hidden px-2 sm:px-14 pb-6 min-h-0 touch-pan-y"
                >
                  {selectedIndex > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedId(filteredItems[selectedIndex - 1].id)
                      }
                      aria-label="Previous asset"
                      className="hidden sm:inline-flex absolute left-3 top-1/2 -translate-y-1/2 z-10 size-10 items-center justify-center rounded-full text-white/70 hover:bg-white/10 hover:text-white cursor-pointer"
                    >
                      <ChevronLeft className="size-5" />
                    </button>
                  )}

                  <div
                    style={{
                      transform: swipeOffsetX
                        ? `translate3d(${swipeOffsetX}px, 0, 0)`
                        : undefined,
                    }}
                    className="flex h-full w-full items-center justify-center transition-transform duration-150 ease-out"
                  >
                    {selectedKind === "image" ? (
                      <img
                        src={selected.url}
                        alt={selected.originalFilename || selected.filename}
                        draggable={false}
                        className="max-h-full max-w-full object-contain"
                      />
                    ) : selectedKind === "video" ? (
                      <video
                        controls
                        autoPlay
                        playsInline
                        src={selected.url}
                        className="max-h-full max-w-full rounded"
                      />
                    ) : selectedKind === "audio" ? (
                      <div className="flex w-80 sm:w-96 flex-col items-center gap-4 rounded-xl bg-white/10 p-8 text-white">
                        <Headphones className="size-10 text-white/90" />
                        <p className="text-sm font-medium text-center truncate max-w-full">
                          {selected.originalFilename || selected.filename}
                        </p>
                        <audio controls src={selected.url} className="w-full" />
                      </div>
                    ) : (
                      <div className="flex flex-col items-center gap-3 rounded-xl bg-white/10 px-10 py-8 text-white">
                        {selectedKind === "document" ? (
                          <FileText className="size-10 text-white/80" />
                        ) : (
                          <File className="size-10 text-white/80" />
                        )}
                        <p className="text-sm font-medium">
                          {selected.originalFilename || selected.filename}
                        </p>
                        <p className="text-xs font-mono text-white/60">
                          {selected.mimeType}
                        </p>
                      </div>
                    )}
                  </div>

                  {selectedIndex < filteredItems.length - 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedId(filteredItems[selectedIndex + 1].id)
                      }
                      aria-label="Next asset"
                      className="hidden sm:inline-flex absolute right-3 top-1/2 -translate-y-1/2 z-10 size-10 items-center justify-center rounded-full text-white/70 hover:bg-white/10 hover:text-white cursor-pointer"
                    >
                      <ChevronRight className="size-5" />
                    </button>
                  )}
                </div>
              </>
            )}
          </DialogPrimitive.Popup>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>

      {/* Pure Metadata File Details Drawer (shadcn Drawer) */}
      <Drawer
        open={isDetailsOpen && Boolean(selected)}
        onOpenChange={setIsDetailsOpen}
        showSwipeHandle
      >
        <DrawerContent className="sm:mx-auto sm:max-w-md">
          <DrawerHeader>
            <DrawerTitle className="text-sm">File Details</DrawerTitle>
          </DrawerHeader>

          {selected && (
            <dl className="space-y-3.5 px-4 pb-6 pt-3 text-xs">
              <div>
                <dt className="text-muted-foreground">Filename</dt>
                <dd className="mt-0.5 break-all font-medium text-foreground">
                  {selected.originalFilename || selected.filename}
                </dd>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <dt className="text-muted-foreground">Type</dt>
                  <dd className="mt-0.5 font-mono text-foreground">
                    {selected.mimeType}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Size</dt>
                  <dd className="mt-0.5 font-mono text-foreground">
                    {formatFileSize(selected.size)}
                  </dd>
                </div>
              </div>

              <div>
                <dt className="text-muted-foreground">Added</dt>
                <dd className="mt-0.5 font-mono text-foreground">
                  {formatDate(selected.createdAt)}
                </dd>
              </div>

              <div>
                <dt className="text-muted-foreground">URL</dt>
                <dd className="mt-0.5 flex items-center gap-2">
                  <span className="truncate font-mono text-[11px] text-muted-foreground flex-1">
                    {selected.url}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopyUrl(selected.url)}
                    aria-label="Copy URL"
                    className="inline-flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
                  >
                    <Copy className="size-3.5" />
                  </button>
                </dd>
              </div>
            </dl>
          )}
        </DrawerContent>
      </Drawer>
    </div>
  );
}

export default function LibraryPage() {
  return (
    <React.Suspense
      fallback={
        <div className="flex flex-1 items-center justify-center py-24">
          <Loader2 className="size-5 animate-spin text-muted-foreground" />
        </div>
      }
    >
      <LibraryPageContent />
    </React.Suspense>
  );
}
